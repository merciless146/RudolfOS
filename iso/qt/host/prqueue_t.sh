#!/bin/bash
# prqueue.py (the owner, 2026-12-06): the merge order and the updater, in a throwaway repository it makes -- no network
# (a stub gh stands in for the GitHub API), no real PRs. Each case: CHANGELOG keeps both sides under the version in
# progress (a hunk under a released version is moved up), one entry per opening **title** (the fuller line kept, a copy
# branch re-adding a line dropped -- on a clean merge too, never only on a conflict -- and, for an entry with no bold
# title, one per exact text); the page takes main's and is rebuilt; a code conflict is
# refused and the merge aborted; a non-Freebuff PR goes to a copy branch and a replacement PR, never to its own branch;
# the order's rules a-e, and a draft or a failing check listed apart.
cd "$(dirname "$0")/../../.."; R=0; n=0
ok(){ n=$((n+1)); if [ "$2" = 0 ]; then echo "PASS $1"; R=$((R+1)); else echo "FAIL $1"; fi; }
PQ="$PWD/iso/systools/prqueue.py"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/fake"; export PATH="$T/bin:$PATH" PRQUEUE_OFFLINE=1 FAKE="$T/fake"
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t

# ---- the stub gh: the files in $FAKE stand in for the API's answers, and what it was asked to create is recorded ----
cat > "$T/bin/gh" <<'PY'
#!/usr/bin/env python3
import json, os, re, sys
F = os.environ['FAKE']; a = sys.argv[1:]
if not a or a[0] != 'api': sys.exit(2)
path = a[1]; fields = {}
for i, x in enumerate(a):
    if x in ('-f', '-F') and i + 1 < len(a):
        k, v = a[i + 1].split('=', 1)
        if x == '-F' and v.startswith('@'): v = open(v[1:]).read()
        fields[k] = v
def rd(name, default='[]'):
    p = os.path.join(F, name)
    return json.load(open(p)) if os.path.exists(p) else json.loads(default)
def rec(name, row):
    p = os.path.join(F, name); l = json.load(open(p)) if os.path.exists(p) else []
    l.append(row); json.dump(l, open(p, 'w'))
m = re.match(r'repos/[^/]+/[^/]+/pulls(\?|$)', path)
if m and 'head' in fields:
    lst = rd('created.json'); num = 900 + len(lst)
    rec('created.json', {'title': fields.get('title'), 'head': fields.get('head'),
                         'base': fields.get('base'), 'body': fields.get('body')})
    print(json.dumps({'number': num, 'html_url': 'https://github.com/x/y/pull/%d' % num})); sys.exit(0)
m = re.search(r'/pulls/(\d+)/files', path)
if m: print(json.dumps(rd('files-%s.json' % m.group(1)))); sys.exit(0)
m = re.search(r'/commits/([0-9a-f]+)/check-runs', path)
if m: print(json.dumps({'check_runs': rd('checks-%s.json' % m.group(1))})); sys.exit(0)
m = re.search(r'/pulls/(\d+)/reviews', path)
if m: print(json.dumps(rd('reviews-%s.json' % m.group(1)))); sys.exit(0)
m = re.search(r'/issues/(\d+)/comments', path)
if m and 'body' in fields:
    rec('comments.json', {'pr': int(m.group(1)), 'body': fields['body']}); print('{}'); sys.exit(0)
if m: print(json.dumps(rd('comments-%s.json' % m.group(1)))); sys.exit(0)
if re.search(r'/pulls\?state=open', path): print(json.dumps(rd('pulls.json'))); sys.exit(0)
print('{}')
PY
chmod +x "$T/bin/gh"

# ---- the repository: origin, and the working clone prqueue runs in ----------------------------------------------
git init -q --bare "$T/origin.git"
git clone -q "$T/origin.git" "$T/work" 2>/dev/null
cd "$T/work" || exit 1
w(){ mkdir -p "$(dirname "$2")"; printf '%s' "$1" > "$2"; }
w '# Rudolf OS changes

## 1.6.3 (in progress)

Summary: the summary line
  its second line.

- base line.
- second base line.
- third base line.
- fourth base line.
- fifth base line.

## 1.6.2

- old line.
' CHANGELOG.md
w '#!/usr/bin/env python3
# stub of desktop/build19.py: the page as it stands (main version, after the conflict) gets the CHANGELOG embedded
import sys
old = open(sys.argv[1], encoding="utf-8").read()
ch = open("../CHANGELOG.md", encoding="utf-8").read()
open(sys.argv[1], "w", encoding="utf-8").write(old + "".join("<p>%s</p>\n" % l for l in ch.splitlines() if l.strip()))
' desktop/build19.py
w '<html>page from main</html>
' iso/www/index.html
w '<html>app page from main</html>
' iso/www/a/x.html
w '#!/usr/bin/env python3
import sys; sys.exit(0)
' iso/systools/deadcheck.py
w '{}' iso/systools/htmlsinks.json
w '{"pages":{}}' desktop/settings-index.json
w '{"SELECTS":{}}' desktop/settings-disp.json
w '/* generated */' iso/sys/rudolfd-confine-pure.h
w '/* generated */' iso/sys/rudolfd-winapi.h
w 'int zz_answer(void) { return 1; }
' iso/x.c
w '# handoff

- nothing waits.
' HANDOFF.md
git add -A && git commit -qm base && git push -q origin HEAD:refs/heads/main
git branch -M main

# ---- fixtures ---------------------------------------------------------------------------------------------------
pr(){ # pr NUMBER TITLE BRANCH SHA BODYFILE [draft] [files...]
  python3 - "$1" "${@:7}" <<'PY'
import json, os, sys
n = sys.argv[1]; files = sys.argv[2:] or ['iso/qt/host/x.sh']
json.dump([{'filename': f} for f in files], open(os.path.join(os.environ['FAKE'], 'files-%s.json' % n), 'w'))
PY
  python3 - "$@" <<'PY'
import json, sys
n, title, branch, sha, bodyf = sys.argv[1:6]
draft = len(sys.argv) > 6 and sys.argv[6] == 'draft'
files = sys.argv[7:] if len(sys.argv) > 7 else ['iso/qt/host/x.sh']
print(json.dumps({'number': int(n), 'title': title, 'body': open(bodyf).read(), 'draft': draft,
                  'mergeable_state': 'clean', 'created_at': '2026-12-0%dT00:00:00Z' % (int(n) % 9 + 1),
                  'head': {'ref': branch, 'sha': sha}, 'base': {'ref': 'main'}, 'user': {'login': 'merciless146'}}))
PY
}
freebody(){ printf 'Does a thing.\n\n\360\237\244\226 Generated with [Freebuff](https://freebuff.com)\n' > "$1"; }
claudebody(){ printf 'Does another thing.\n\n\360\237\244\226 Generated with [Claude Code](https://claude.com/claude-code)\n' > "$1"; }
setfixture(){ python3 -c '
import json, os, sys
p = os.path.join(os.environ["FAKE"], "pulls.json")
old = json.load(open(p)) if sys.argv[1] == "--append" and os.path.exists(p) else []
new = [json.loads(l) for l in sys.stdin if l.strip()]
json.dump(old + new, open(p, "w"))
' "${1:-}"; }
clean(){ [ -z "$(git -C "$T/work" status --porcelain --untracked-files=no)" ]; }

# ---- 1. CHANGELOG: both sides kept under 1.6.3 (a hunk under 1.6.2 moved up), and the page rebuilt, Freebuff's own ---
git checkout -q main
git checkout -qb feat-a
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('- base line.\n','- base line.\n- New: our 1.6.3 line.\n')
s=s.replace('- old line.\n','- old line.\n- New: our 1.6.2 line.\n')
open(p,'w').write(s)
PY
git commit -qam 'ours'; A=$(git rev-parse HEAD)
git checkout -q main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('- base line.\n','- base line.\n- Fixed: main 1.6.3 line.\n')
s=s.replace('- old line.\n','- old line.\n- Fixed: main 1.6.2 line.\n')
open(p,'w').write(s)
PY
w '<html>page from main, changed</html>
' iso/www/index.html
git commit -qam 'theirs' && git push -q origin main
git checkout -q feat-a; git push -q origin feat-a; A=$(git rev-parse HEAD)
freebody "$T/body-a"; pr 101 'Add the thing' feat-a "$A" "$T/body-a" ready CHANGELOG.md iso/www/index.html | setfixture
out1=$(python3 "$PQ" --repo "$T/work" fix 101 2>&1); rc1=$?
printf '%s' "$out1" | grep -q 'merge pushed to feat-a' && [ $rc1 = 0 ]
ok "1. fix 101 merges main in and pushes to Freebuff's own branch" $([ $? = 0 ] && echo 0 || { echo "$out1"; echo 1; })
got=$(git -C "$T/work" cat-file -p origin/feat-a:CHANGELOG.md)
printf '%s' "$got" | grep -q 'our 1.6.3 line' && printf '%s' "$got" | grep -q 'main 1.6.3 line' &&
  ! printf '%s' "$got" | grep -q '^<<<<<<<\|^>>>>>>>' && printf '%s' "$got" | grep -q 'our 1.6.2 line' &&
  printf '%s' "$got" | grep -q 'main 1.6.2 line'
ok "1a. the CHANGELOG keeps both sides, no markers" $?
[ "$(printf '%s' "$got" | grep -n 'our 1.6.2 line' | cut -d: -f1)" -lt "$(printf '%s' "$got" | grep -n '## 1.6.2' | cut -d: -f1)" ]
ok "1b. a hunk under a released version is moved up, never left there" $?
page=$(git -C "$T/work" cat-file -p origin/feat-a:iso/www/index.html)
printf '%s' "$page" | grep -q 'our 1.6.3 line' && printf '%s' "$page" | grep -q 'main 1.6.3 line'
ok "1c. the page was rebuilt with both (it embeds the CHANGELOG)" $?
printf '%s' "$page" | grep -q 'page from main, changed' && ! printf '%s' "$page" | grep -q 'page from main</html>'
ok "1d. the page took main's before the rebuild" $?
[ "$(git -C "$T/work" rev-list --parents -n1 origin/feat-a | wc -w)" = 3 ]
ok "1e. the merge commit has two parents" $?
clean; ok "1f. the working checkout is left clean" $?

# ---- 2. the page's a/*.html as well: main's, then rebuilt ---------------------------------------------------
git checkout -q main
git checkout -qb feat-page main
w '<html>app page from ours</html>
' iso/www/a/x.html; git commit -qam 'ours page'; git push -q origin feat-page; P=$(git rev-parse HEAD)
git checkout -q main; w '<html>app page from main, changed</html>
' iso/www/a/x.html; w '<html>page from main again</html>
' iso/www/index.html; git commit -qam 'theirs page' && git push -q origin main
git checkout -q feat-page
freebody "$T/body-p"; pr 102 'Change the page' feat-page "$P" "$T/body-p" ready iso/www/index.html iso/www/a/x.html | setfixture
out2=$(python3 "$PQ" --repo "$T/work" fix 102 2>&1); rc2=$?
printf '%s' "$out2" | grep -q 'merge pushed to feat-page' && [ $rc2 = 0 ]
ok "2. fix 102 (the page and a/ page) merges main in" $([ $? = 0 ] && echo 0 || { echo "$out2"; echo 1; })
q=$(git -C "$T/work" cat-file -p origin/feat-page:iso/www/a/x.html)
printf '%s' "$q" | grep -q 'app page from main, changed' && ! printf '%s' "$q" | grep -q 'from ours'
ok "2a. a/ page takes main's" $?
git -C "$T/work" cat-file -p origin/feat-page:iso/www/index.html | grep -q '<p>- base line.</p>' &&
  git -C "$T/work" cat-file -p origin/feat-page:iso/www/index.html | grep -q 'page from main again'
ok "2b. the page is the rebuild (build19's output), not main's file as it was" $?

# ---- 3. a code conflict: refused, the merge aborted, the branch untouched --------------------------------------
git checkout -q main
git checkout -qb feat-code main
w 'int zz_answer(void) { return 2; }
' iso/x.c; git commit -qam 'ours code'; git push -q origin feat-code; C1=$(git rev-parse HEAD)
git checkout -q main; w 'int zz_answer(void) { return 3; }
' iso/x.c; git commit -qam 'theirs code' && git push -q origin main
git checkout -q feat-code
freebody "$T/body-c"; pr 103 'Change the code' feat-code "$C1" "$T/body-c" ready iso/x.c | setfixture
out3=$(python3 "$PQ" --repo "$T/work" fix 103 2>&1); rc3=$?
printf '%s' "$out3" | grep -q 'conflicting files: iso/x.c' && printf '%s' "$out3" | grep -q 'aborted'
ok "3. a code conflict is refused and named" $([ $? = 0 ] && echo 0 || { echo "$out3"; echo 1; })
[ "$(git -C "$T/work" rev-parse origin/feat-code)" = "$C1" ]
ok "3a. its branch is untouched" $?
clean && [ -z "$(git -C "$T/work" diff --diff-filter=U --name-only)" ]
ok "3b. the merge was aborted (nothing left unmerged)" $?

# ---- 4. Claude's PR: a copy branch, a replacement PR, a comment -- never a push to its own ----------------------
git checkout -q main
git checkout -qb feat-c main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read(); s=s.replace('- base line.\n','- base line.\n- New: Claude line.\n'); open(p,'w').write(s)
PY
git commit -qam 'claude ours'; git push -q origin feat-c; K=$(git rev-parse HEAD)
git checkout -q main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read(); s=s.replace('- base line.\n','- base line.\n- Fixed: main again.\n'); open(p,'w').write(s)
PY
git commit -qam 'main again' && git push -q origin main
git checkout -q feat-c
claudebody "$T/body-k"; pr 104 'A Claude change' feat-c "$K" "$T/body-k" ready CHANGELOG.md | setfixture
out4=$(python3 "$PQ" --repo "$T/work" fix 104 2>&1); rc4=$?
[ "$(git -C "$T/work" rev-parse origin/feat-c)" = "$K" ] && git -C "$T/work" rev-parse -q --verify origin/feat-c-b >/dev/null
ok "4. Claude's branch is not pushed to; a copy branch holds the merge" $([ $? = 0 ] && echo 0 || { echo "$out4"; echo 1; })
python3 - "$T/fake/created.json" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))
assert c[-1]['head'].endswith('-b') and c[-1]['base'] == 'main' and c[-1]['title'].endswith('(copy, up to date with main)'), c[-1]
assert c[-1]['body'].startswith('\u2747\ufe0f Approval/merge only.') and 'A copy of #104 with main merged in' in c[-1]['body']
assert 'Freebuff' in c[-1]['body'].splitlines()[-1]
PY
ok "4a. a replacement PR is opened: the copy's head, main, the copy's body and Freebuff's trailer" $?
python3 - "$T/fake/comments.json" <<'PY'
import json, sys
c = json.load(open(sys.argv[1]))
assert any(x['pr'] == 104 and x['body'].startswith('Replaced by #900') for x in c), c
PY
ok "4b. the original PR is told: Replaced by #900" $?
printf '%s' "$out4" | grep -q 'CLOSE UNMERGED' && printf '%s' "$out4" | grep -q 'feat-c-b'
ok "4c. fix prints the copy and the PR to close unmerged" $([ $? = 0 ] && echo 0 || { echo "$out4"; echo 1; })

# ---- 5. the order's rules a-e -----------------------------------------------------------------------------------
git checkout -q main
mk(){ git checkout -q -b "$1" main; mkdir -p "$(dirname "$2")"; echo "$3" > "$2"; git add -A; git commit -qm "$1"; git push -q origin "$1"; git rev-parse HEAD; }
S1=$(mk r-noshared iso/qt/host/one.sh 'one')
S2=$(mk r-fixfix desktop/fix.js 'fix')
S3=$(mk r-plan docs/plan-1.7.md 'plan')
S4=$(mk r-shared1 CHANGELOG.md 'shared1')
S5=$(mk r-shared2 iso/www/index.html 'shared2')
S6=$(mk r-dep iso/qt/host/six.sh 'six')
S7=$(mk r-draft iso/qt/host/seven.sh 'seven')
S8=$(mk r-red iso/qt/host/eight.sh 'eight')
freebody "$T/b1"; freebody "$T/b2"; freebody "$T/b3"; freebody "$T/b4"; freebody "$T/b5"
printf 'Merge #202 first. Does the thing.\n\n\360\237\244\226 Generated with [Freebuff](https://freebuff.com)\n' > "$T/b6"
freebody "$T/b7"; freebody "$T/b8"
{ pr 201 'Sweep one' r-noshared "$S1" "$T/b1" ready iso/qt/host/one.sh
  pr 202 'Fix the VPN check' r-fixfix "$S2" "$T/b2" ready desktop/fix.js
  pr 203 'Plan 1.7' r-plan "$S3" "$T/b3" ready docs/plan-1.7.md
  pr 204 'Shared one' r-shared1 "$S4" "$T/b4" ready CHANGELOG.md
  pr 205 'Shared two' r-shared2 "$S5" "$T/b5" ready iso/www/index.html
  pr 206 'Depends on 202' r-dep "$S6" "$T/b6" ready iso/qt/host/six.sh
} | setfixture
pr 207 'Draft thing' r-draft "$S7" "$T/b7" draft iso/qt/host/seven.sh | setfixture --append
pr 208 'Red checks' r-red "$S8" "$T/b8" ready iso/qt/host/eight.sh | setfixture --append
echo '[{"name":"VPN check","status":"completed","conclusion":"failure"}]' > "$T/fake/checks-$S8.json"
out5=$(python3 "$PQ" --repo "$T/work" plan 2>&1)
order=$(printf '%s' "$out5" | sed -n '/^MERGE ORDER/,/^NOT READY/p' | grep -E '^  [0-9]+\. #20' | grep -o '#20[0-9]' | tr '\n' ' ')
[ "$order" = '#202 #201 #206 #203 #204 #205 ' ] || { echo "order was: $order" >&2; printf '%s\n' "$out5" >&2; }
ok "5. the order: no shared file first, a fix before plans, oldest first, the dependency last" \
  $([ "$order" = '#202 #201 #206 #203 #204 #205 ' ] && echo 0 || echo 1)
printf '%s' "$out5" | grep -q 'will need fixing after #204 merges'
ok "5a. a shared-file PR says which earlier one it needs fixing after" $?
printf '%s' "$out5" | grep -q '#207 -- draft' && printf '%s' "$out5" | grep -q '#208 -- checks failed: VPN check'
ok "5b. a draft and a failing check are listed apart, not in the order" $?
printf '%s' "$out5" | grep -q 'depends on: #202'
ok "5c. a body's \"merge #N first\" is a dependency" $?

# ---- 6. a copy branch re-adding a title: one entry per title, the fuller line kept, never both -------------------
git checkout -q main
git checkout -qb feat-dup main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('- base line.\n',
            '- base line.\n- Fixed: **a hung check can no longer hold a runner** The test no longer awaits it,\n'
            '  so it ran on for hours.\n')
open(p,'w').write(s)
PY
git commit -qam 'ours: the short line'; git push -q origin feat-dup; D1=$(git rev-parse HEAD)
git checkout -q main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('- base line.\n',
            '- base line.\n- Fixed: **a hung check can no longer hold a runner** The test no longer awaits it, every run\n'
            '  has a timeout, and File Explorer\'s chooser stops at 512 MB.\n')
open(p,'w').write(s)
PY
git commit -qam 'theirs: the fuller line' && git push -q origin main
git checkout -q feat-dup
freebody "$T/body-d"; pr 105 'Rework the hung check test' feat-dup "$D1" "$T/body-d" ready CHANGELOG.md | setfixture --append
out6=$(python3 "$PQ" --repo "$T/work" fix 105 2>&1); rc6=$?
printf '%s' "$out6" | grep -q '1 duplicate entry dropped' && [ $rc6 = 0 ]
ok "6. fix 105 merges a re-added title and says the duplicate was dropped" $([ $? = 0 ] && echo 0 || { echo "$out6"; echo 1; })
g=$(git -C "$T/work" cat-file -p origin/feat-dup:CHANGELOG.md)
[ "$(printf '%s' "$g" | grep -c '^- Fixed: \*\*a hung check can no longer hold a runner\*\*')" = 1 ] &&
  printf '%s' "$g" | grep -q '512 MB' && ! printf '%s' "$g" | grep -q 'so it ran on for hours'
ok "6a. one entry with that title survives: the fuller line, and the shorter entry's tail is gone too" $?
[ "$(git -C "$T/work" cat-file -p origin/feat-dup:iso/www/index.html | grep -c 'a hung check can no longer hold a runner')" = 1 ]
ok "6b. the rebuilt page has it once" $?

# ---- 7. a clean merge (no conflict) that changes CHANGELOG: the same opening title added twice is still dropped -----
git checkout -q main
git checkout -qb feat-clean main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('\n## 1.6.2\n',
            '\n- NVIDIA\'s driver is **kept with every update** (branch, Part 19).\n'
            '- Fixed: **the updater no longer doubles a line** Our sentence.\n'
            '\n## 1.6.2\n', 1)
open(p,'w').write(s)
PY
git commit -qam 'ours: the title at the end of the section'; git push -q origin feat-clean; E1=$(git rev-parse HEAD)
git checkout -q main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('- base line.\n',
            '- base line.\n'
            '- Fixed: **the updater no longer doubles a line** Our sentence, and main says why it doubled: the copy branch added it again.\n'
            "- NVIDIA's driver is **kept with every update** (main, Part 19, item 2).\n", 1)
open(p,'w').write(s)
PY
git commit -qam 'theirs: the title after the base line' && git push -q origin main
git checkout -q feat-clean
freebody "$T/body-e"; pr 106 'Fix the updater line' feat-clean "$E1" "$T/body-e" ready CHANGELOG.md | setfixture --append
out7=$(python3 "$PQ" -v --repo "$T/work" fix 106 2>&1); rc7=$?
printf '%s' "$out7" | grep -q 'merge pushed to feat-clean' && [ $rc7 = 0 ] &&
  ! printf '%s' "$out7" | grep -q 'kept both sides of'
ok "7. fix 106 merges a CHANGELOG-changing branch with no conflict at all" $([ $? = 0 ] && echo 0 || { echo "$out7"; echo 1; })
printf '%s' "$out7" | grep -q '1 duplicate entry dropped'
ok "7a. the clean merge's doubled opening title is dropped too" $([ $? = 0 ] && echo 0 || { echo "$out7"; echo 1; })
h=$(git -C "$T/work" cat-file -p origin/feat-clean:CHANGELOG.md)
[ "$(printf '%s' "$h" | grep -c '^- Fixed: \*\*the updater no longer doubles a line\*\*')" = 1 ] &&
  printf '%s' "$h" | grep -q 'main says why it doubled' && ! printf '%s' "$h" | grep -q 'Our sentence\.$'
ok "7b. one entry survives: main's fuller line, the branch's shorter one gone" $?
[ "$(printf '%s' "$h" | grep -c 'kept with every update')" = 2 ]
ok "7c. a bold word mid-sentence is no title: both NVIDIA entries stay" $?
[ "$(git -C "$T/work" cat-file -p origin/feat-clean:iso/www/index.html | grep -c 'the updater no longer doubles a line')" = 1 ]
ok "7d. the page has it once (rebuilt after the drop)" $?
[ "$(git -C "$T/work" rev-list --parents -n1 origin/feat-clean | wc -w)" = 3 ] && clean
ok "7e. the merge commit has two parents and the checkout is clean" $?
F1=$(git -C "$T/work" rev-parse origin/feat-clean)
freebody "$T/body-f"; pr 107 'Up to date already' feat-clean "$F1" "$T/body-f" ready CHANGELOG.md | setfixture --append
out7b=$(python3 "$PQ" --repo "$T/work" fix 107 2>&1); rc7b=$?
printf '%s' "$out7b" | grep -q 'current: already up to date with main' && [ $rc7b = 0 ] &&
  [ "$(git -C "$T/work" rev-parse origin/feat-clean)" = "$F1" ]
ok "7f. a PR already up to date says so, and nothing is pushed" $([ $? = 0 ] && echo 0 || { echo "$out7b"; echo 1; })

# ---- 8. an entry with no bold title (the Part 19 lines, WendigOS 3.0): its exact text is the key ------------------
git checkout -q main
git checkout -qb feat-notext main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('- base line.\n',
            '- base line.\n- Part 19, item 2, word for word: the same entry on both sides.\n', 1)
open(p,'w').write(s)
PY
git commit -qam 'ours: the entry, after the base line'; git push -q origin feat-notext; G1=$(git rev-parse HEAD)
git checkout -q main
python3 - <<'PY'
p='CHANGELOG.md'; s=open(p).read()
s=s.replace('- base line.\n',
            '- base line.\n- Fixed: **another entry entirely** (ours differs, so the conflict keeps both).\n', 1)
s=s.replace('\n## 1.6.2\n',
            '\n- Part 19, item 2, word for word: the same entry on both sides.\n\n## 1.6.2\n', 1)
open(p,'w').write(s)
PY
git commit -qam 'theirs: another entry there, the same one at the end' && git push -q origin main
git checkout -q feat-notext
freebody "$T/body-g"; pr 107 'The same untitled line twice' feat-notext "$G1" "$T/body-g" ready CHANGELOG.md | setfixture --append
out8=$(python3 "$PQ" --repo "$T/work" fix 107 2>&1); rc8=$?
printf '%s' "$out8" | grep -q 'merge pushed to feat-notext' && [ $rc8 = 0 ]
ok "8. fix 107 merges an untitled entry added on both sides" $([ $? = 0 ] && echo 0 || { echo "$out8"; echo 1; })
printf '%s' "$out8" | grep -q '1 duplicate entry dropped'
ok "8a. one with the same exact text is dropped, though it has no bold title" $([ $? = 0 ] && echo 0 || { echo "$out8"; echo 1; })
k=$(git -C "$T/work" cat-file -p origin/feat-notext:CHANGELOG.md)
[ "$(printf '%s' "$k" | grep -c '^- Part 19, item 2, word for word: the same entry on both sides\.$')" = 1 ] &&
  printf '%s' "$k" | grep -q 'another entry entirely'
ok "8b. one entry survives, and the other side of the conflict is still there" $?
[ "$(git -C "$T/work" cat-file -p origin/feat-notext:iso/www/index.html | grep -c 'word for word: the same entry on both sides')" = 1 ]
ok "8c. the rebuilt page has it once" $?
[ "$(git -C "$T/work" rev-list --parents -n1 origin/feat-notext | wc -w)" = 3 ] && clean
ok "8d. the merge commit has two parents and the checkout is clean" $?

echo "$R/$n passed"; [ $R = $n ]
