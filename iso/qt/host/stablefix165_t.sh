#!/bin/sh
# 1.6.5: a repair of the stable release (iso/systools/stablefix.sh and the release workflow's "fix"): built from stable's own source and patches
# that are files on main, and from nothing else. A made-up repository with made-up lists; no key, no network. The workflow's own steps are
# read out of the .yml and run. Then each check is taken out of a copy of the script, and the case that is there for it has to fail.
#   sh stablefix165_t.sh      (needs git, python3 with yaml)
HERE=$(cd "$(dirname "$0")" && pwd); ROOT=$(cd "$HERE/../../.." && pwd); T=$(mktemp -d /tmp/stablefix.XXXXXX); trap 'rm -rf "$T"' EXIT
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
N=0; F=0; ok() { N=$((N+1)); if [ "$2" = 1 ]; then echo "PASS $1"; else echo "FAIL $1 - $(echo "$3" | tr '\n' ' ' | cut -c1-300)"; F=$((F+1)); fi; }
man() { mkdir -p $1; printf 'rudolf-system 1\nserial %s\nversion %s\n' "$2" "$3" > $1/manifest.txt; echo "sig-$2" > $1/manifest.sig; echo "key-$1" > $1/key.txt; }
O=$T/origin; mk() { cd "$T"; rm -rf $O $T/w; git init -q -b main $O; cd $O; mkdir -p iso/sys iso/systools iso/boot desktop .github/workflows
	echo 1.6.4 > iso/VERSION; printf 'one\ntwo\nthree\n' > iso/sys/rudolf-native.c; echo key > iso/trusted-keys.txt; echo a > iso/systools/ci_release.sh; printf '## 1.6.4\nSummary: old\n' > CHANGELOG.md; echo u > iso/sys/rudolf-update.c
	mkdir -p iso/www/a; echo app > desktop/app.js; printf 'docs\n' > iso/www/blitzen-docs.json; printf '%s\n' 'import glob,hashlib,os,sys' 't="".join(open(f).read() for f in sorted(glob.glob("*.js")))+open("../CHANGELOG.md").read()' 'h=hashlib.sha256(t.encode()).hexdigest()[:8];o=sys.argv[1];a=os.path.join(os.path.dirname(o),"a")' '[os.remove(f) for f in glob.glob(a+"/*")]' 'open(o,"w").write("page "+h+chr(10));open(a+"/"+h+".html","w").write(h+chr(10));open(os.path.dirname(o)+"/blitzen-docs.json","w").write("changed"+chr(10))' > desktop/build19.py; (cd desktop && python3 build19.py ../iso/www/index.html); printf 'docs\n' > iso/www/blitzen-docs.json; [ -z "$STALE" ] || echo stale > iso/www/index.html
	git add -A; git commit -qm stable; BASE=$(git rev-parse HEAD); echo 1.6.5 > iso/VERSION; printf 'one\nTWO of 1.6.5\nthree\nfour\n' > iso/sys/rudolf-native.c; echo later > desktop/new.js; git add -A; git commit -qm next
	git checkout -q --orphan gh-pages; git rm -rqf . ; man stable 2026122510 1.6.4.261225; man beta 2026122623 1.6.5.261226; git add -A; git commit -qm lists; git checkout -q main; }
# a patch made on the stable source by a command, kept on main as patch $1 of 1.6.4
patch_() { git checkout -q --detach $BASE; sh -c "$2" ; git add -A; git commit -qm "repair $1"; git format-patch -q -1 --stdout > $T/p.patch; git checkout -q main; mkdir -p iso/stable-fix/1.6.4; echo "$BASE" > iso/stable-fix/1.6.4/BASE; cp $T/p.patch "iso/stable-fix/1.6.4/$1.patch"; git add -A; git commit -qm "patch $1"; }
good() { patch_ 0001-mend "sed -i 's/three/three, mended/' iso/sys/rudolf-native.c; sed -i 's/old/one thing mended/' CHANGELOG.md"; }
work() { cd "$T"; rm -rf $T/w; git clone -q $O $T/w; cd $T/w; git fetch -q origin gh-pages:refs/remotes/origin/gh-pages; }
S=${SCRIPT:-$ROOT/iso/systools/stablefix.sh}; run() { sh $S "$@" 2>&1; }
cases() {
bad=; mk; good; work; o=$(run tree 1.6.4 $T/src.txt); r=$?
ok "1. the tree is stable's source with the patch and nothing of main's: its version 1.6.4, no 1.6.5 file" "$([ $r = 0 ] && [ "$(cat iso/VERSION)" = 1.6.4 ] && [ ! -e desktop/new.js ] && [ "$(sed -n 3p iso/sys/rudolf-native.c)" = 'three, mended' ] && [ "$(sed -n 2p iso/sys/rudolf-native.c)" = two ] && [ ! -d iso/stable-fix ] && echo 1)" "$o"
ok "2. it says what it was built from, and git archive (the published source) has the patch" "$(grep -q '^version 1.6.4$' $T/src.txt && grep -q "^base $BASE$" $T/src.txt && [ "$(sed -n 's/^tree //p' $T/src.txt)" = "$(git rev-parse HEAD^{tree})" ] && git archive HEAD iso | tar xO iso/sys/rudolf-native.c | grep -q mended && echo 1)" "$(cat $T/src.txt)"
work; o=$(run check 1.6.4); r=$?; ok "3. check does the same in a copy: main's tree untouched, no copy left" "$([ $r = 0 ] && [ "$(cat iso/VERSION)" = 1.6.5 ] && [ "$(git worktree list | wc -l)" = 1 ] && echo 1)" "$o"
for v in 1.6 '1.6.4;id' ../1.6.4 1.6.3 1.6.5; do work; o=$(run tree "$v" $T/x); r=$?; [ $r != 0 ] && [ "$(cat iso/VERSION)" = 1.6.5 ] || bad="$bad $v"; done; ok "4. any other version is refused: half a one, a command, a path, one without a repair, the one in progress" "$([ -z "$bad" ] && echo 1)" "$bad"
# what a patch may not touch
bad=; for w in 'echo x >> iso/systools/ci_release.sh' 'echo x >> iso/trusted-keys.txt' 'mkdir -p .github/workflows; echo x > .github/workflows/a.yml' 'mkdir -p iso/boot/sb; echo x > iso/boot/sb/k.crt' 'echo 9 > iso/VERSION' 'git mv iso/trusted-keys.txt iso/sys/k.txt' 'git rm -q iso/trusted-keys.txt' 'git mv iso/sys/rudolf-native.c iso/systools/n.c' 'echo x >> iso/sys/rudolf-update.c' 'mkdir -p iso/initramfs; echo x > iso/initramfs/init' 'ln -s /etc/passwd iso/sys/l'; do mk; patch_ 0001-x "$w"; work; o=$(run tree 1.6.4 $T/x) && bad="$bad [$w]"; done
ok "5. a patch that changes, makes, renames or deletes what signs, builds or starts the system, its keys or its version, or brings a link, is refused (11 of them)" "$([ -z "$bad" ] && echo 1)" "$bad"
mk; good; git show HEAD:iso/stable-fix/1.6.4/0001-mend.patch | sed 's#b/iso/sys/rudolf-native.c#b/../../out.c#g' > iso/stable-fix/1.6.4/0001-mend.patch; git commit -qam up; work; o=$(run tree 1.6.4 $T/x); r=$?; ok "6. a patch that leaves the source is refused" "$([ $r != 0 ] && [ ! -e $T/out.c ] && echo 1)" "$o"
mk; good; git rev-parse HEAD > iso/stable-fix/1.6.4/BASE; git commit -qam b; work; o1=$(run tree 1.6.4 $T/x); r1=$?
mk; good; git checkout -q --orphan side; echo 1.6.4 > iso/VERSION; git add -A; git commit -qm side; X=$(git rev-parse HEAD); git checkout -qf main; echo $X > iso/stable-fix/1.6.4/BASE; git commit -qam b; work; git fetch -q origin side; o2=$(run tree 1.6.4 $T/x); r2=$?
ok "7. a starting point of another version, or one that was never in main, is refused" "$([ $r1 != 0 ] && [ $r2 != 0 ] && echo "$o2" | grep -q 'never in main' && echo 1)" "$o1 / $o2"
mk; good; git checkout -q gh-pages; man stable 2026123010 1.6.5.261230; git add -A; git commit -qm x; git checkout -q main; work; o=$(run tree 1.6.4 $T/x); r=$?; ok "8. once stable is 1.6.5, 1.6.4 is no longer repaired" "$([ $r != 0 ] && echo 1)" "$o"
mk; good; sed -i 's/^-three/-THREE/' iso/stable-fix/1.6.4/0001-mend.patch; git commit -qam x; work; o=$(run tree 1.6.4 $T/x); r=$?; ok "9. a patch that does not go on is refused, whole" "$([ $r != 0 ] && echo "$o" | grep -q 'does not go onto' && echo 1)" "$o"
mk; good; mkdir -p iso/stable-fix/1.6.4; cp iso/stable-fix/1.6.4/0001-mend.patch "iso/stable-fix/1.6.4/a b;c.patch"; git add -A; git commit -qm x; work; o=$(run tree 1.6.4 $T/x); r=$?; ok "10. a patch with a name that is not plain is refused" "$([ $r != 0 ] && echo 1)" "$o"
# the built page: made here from the repaired source, never brought
mk; good; work; P0=$(git show $BASE:iso/www/index.html); run tree 1.6.4 $T/a.txt >/dev/null; P1=$(cat iso/www/index.html); W1=$(cd desktop && python3 build19.py ../iso/www/index.html; cat ../iso/www/index.html); L=$(git ls-tree --name-only HEAD iso/www/a/ | wc -l); J=$(git show HEAD:iso/www/blitzen-docs.json); work; run tree 1.6.4 $T/b.txt >/dev/null
ok "23. the page is the repaired source's own, its old files gone, Blitzen's list as it was, and the same tree comes out each time" "$([ "$P1" != "$P0" ] && [ "$P1" = "$W1" ] && [ "$L" = 1 ] && [ "$J" = docs ] && [ -n "$(cat $T/a.txt)" ] && cmp -s $T/a.txt $T/b.txt && echo 1)" "$P0 / $P1 / $W1 / $L / $J"
mk; patch_ 0001-x 'echo mine > iso/www/index.html'; work; o=$(run tree 1.6.4 $T/x); r=$?; ok "24. a patch that brings its own built page is refused" "$([ $r != 0 ] && echo "$o" | grep -q 'iso/www/index.html' && echo 1)" "$o"
STALE=1; mk; STALE=; good; work; o=$(run tree 1.6.4 $T/x); r=$?; ok "25. a version whose own page does not come out as it was released is not repaired" "$([ $r != 0 ] && echo "$o" | grep -q 'does not come out here' && echo 1)" "$o"
# the promotion
fixlist() { cd $O; git checkout -q gh-pages; man fix $1 1.6.4.261227; cp $T/src.txt fix/; mv fix/src.txt fix/source.txt; git add -A; git commit -qm fix; git checkout -q main; }
mk; good; work; run tree 1.6.4 $T/src.txt >/dev/null; fixlist 2026122705; work; o=$(sh $S promote 2026122705 2>$T/e); r=$?; ok "11. the repair's release is promoted from its own list, its tree made again (for the disc's source and notes)" "$([ $r = 0 ] && [ "$o" = fix ] && [ "$(cat iso/VERSION)" = 1.6.4 ] && echo 1)" "$o $(cat $T/e)"
work; o=$(sh $S promote 2026122623 2>$T/e); r=$?; ok "12. a beta is promoted from the beta list, main's tree as it is" "$([ $r = 0 ] && [ "$o" = beta ] && [ "$(cat iso/VERSION)" = 1.6.5 ] && echo 1)" "$o $(cat $T/e)"
work; o=$(run promote 2026122700); r=$?; o2=$(run promote 'x;id'); r2=$?; ok "13. a release on neither list, or no number, is refused" "$([ $r != 0 ] && [ $r2 != 0 ] && echo 1)" "$o $o2"
cd $O; sed -i 's/three, mended/three, changed later/' iso/stable-fix/1.6.4/0001-mend.patch; git commit -qam later; work; o=$(run promote 2026122705); r=$?; ok "14. patches changed since the build: not promoted" "$([ $r != 0 ] && echo "$o" | grep -q 'no longer those' && echo 1)" "$o"
cd $O; git checkout -q gh-pages; man stable 2026122705 1.6.4.261227; rm -rf fix; git add -A; git commit -qm promoted; git checkout -q main; work; o=$(run promote 2026122623); r=$?; ok "15. a beta older than the repaired stable is not promoted over it (computers would refuse it)" "$([ $r != 0 ] && echo "$o" | grep -q 'not newer' && echo 1)" "$o"
}
# the workflow's own steps
step() { python3 - "$ROOT/.github/workflows/rudolf-release3.yml" "$1" <<'P'
import sys,yaml
d=yaml.safe_load(open(sys.argv[1]))
for s in d['jobs']['release']['steps']:
    if s.get('name','').startswith(sys.argv[2]): print(s['run']); break
else: sys.exit(1)
P
}
flow() {
python3 - "$ROOT/.github/workflows/rudolf-release3.yml" <<'P' && r=1 || r=0
import sys,yaml
d=yaml.safe_load(open(sys.argv[1])); S=d['jobs']['release']['steps']; n=[s.get('name','') for s in S]; i=n.index('What is built, or promoted')
keys=[k for k,s in enumerate(S) if 'secrets.' in str(s)]; assert i==1 and min(keys)>i, keys
assert d['jobs']['release']['environment']=='release' and set(d[True]['workflow_dispatch']['inputs'])>={'promote','fix'} and list(d[True])==['workflow_dispatch']
for w in ('Debian 13 base','Blitzen model'): assert "inputs.fix == ''" in next(s for s in S if s.get('name','').startswith(w))['if']
P
ok "16. the workflow decides what is built before any step that has a key, still in the release environment and by hand alone; Debian's base and the model list are left alone by a repair" "$r"
o=$(python3 - "$ROOT" "${WF:-$ROOT/.github/workflows/rudolf-release3.yml}" <<'P'
import sys,yaml,re,subprocess,glob,os
R=sys.argv[1]; S=yaml.safe_load(open(sys.argv[2]))['jobs']['release']['steps']; bad=[]; n=0
bases={os.path.basename(os.path.dirname(b)):[l.strip() for l in open(b) if not l.startswith('#')][0] for b in glob.glob(R+'/iso/stable-fix/*/BASE')}
V=subprocess.run(['git','-C',R,'show','origin/gh-pages:stable/manifest.txt'],capture_output=True,text=True).stdout
V=re.search(r'^version (\d+\.\d+\.\d+)',V,re.M); bases={k:v for k,v in bases.items() if not V or k==V[1]}
for s in S:
    if s.get('name')=='What is built, or promoted' or "inputs.fix == ''" in str(s.get('if','')): continue
    for f in sorted(set(re.findall(r'\biso/[\w./-]+\.(?:py|sh|crt|txt)\b',re.sub(r'^\s*#.*$','',s.get('run') or '',flags=re.M)+str(s.get('env','')),re.I))):
        for v,b in bases.items():
            n+=1
            if subprocess.run(['git','-C',R,'cat-file','-e',f'{b}:{f}'],capture_output=True).returncode: bad.append(f"{f} (step \"{s.get('name')}\") is not in {v}: that step needs inputs.fix == ''")
print('; '.join(bad) or f'ok {n}')
P
); ok "22. every file a step uses in a repair is in that version's own source (a step newer than stable is left out by its if)" "$(echo "$o" | grep -Eqx 'ok [0-9]+' && echo 1)" "$o"
mk; mkdir -p iso/systools; cp $S iso/systools/stablefix.sh; git add -A; git commit -qm s; good; work; RT=$T/rt; rm -rf $RT; mkdir -p $RT; : > $T/out
step 'What is built' > $T/s.sh; o=$(cd $T/w && RUNNER_TEMP=$RT GITHUB_OUTPUT=$T/out GITHUB_REF=refs/heads/main FIX=1.6.4 PROMOTE= DISC= bash -e $T/s.sh 2>&1); r=$?
ok "17. its first step, with fix=1.6.4: the tree is the repair" "$([ $r = 0 ] && [ "$(cat $T/w/iso/VERSION)" = 1.6.4 ] && grep -q '^tree ' $RT/source.txt && echo 1)" "$o"
bad=; for e in "GITHUB_REF=refs/heads/x FIX=1.6.4 PROMOTE= DISC=" "GITHUB_REF=refs/heads/main FIX=1.6.4 PROMOTE=2026122623 DISC=" "GITHUB_REF=refs/heads/main FIX=1.6.4 PROMOTE= DISC=1.6.9" "GITHUB_REF=refs/heads/x FIX= PROMOTE=2026122623 DISC="; do work; (cd $T/w && env RUNNER_TEMP=$RT GITHUB_OUTPUT=$T/out $e bash -e $T/s.sh >/dev/null 2>&1) && bad="$bad [$e]"; done; ok "18. ...refused from another branch, and together with a promotion or a disc" "$([ -z "$bad" ] && echo 1)" "$bad"
work; (cd $T/w && env RUNNER_TEMP=$RT GITHUB_OUTPUT=$T/out GITHUB_REF=refs/heads/main FIX= PROMOTE= DISC= bash -e $T/s.sh) >/dev/null 2>&1; r=$?; ok "19. ...an ordinary build: main's tree, untouched" "$([ $r = 0 ] && [ "$(cat $T/w/iso/VERSION)" = 1.6.5 ] && [ "$(git -C $T/w status --porcelain | wc -l)" = 0 ] && echo 1)"
# Publish, then Promote, with gh and the tools that need a key replaced by stand-ins
mkdir -p $T/bin; printf '#!/bin/sh\nexit 0\n' > $T/bin/gh; chmod +x $T/bin/gh
pages() { rm -rf $RT/pages; git clone -q -b gh-pages $O $RT/pages; git -C $O config receive.denyCurrentBranch ignore; }
sub() { sed "s/\${{ steps.build.outputs.serial }}/$1/g; s/\${{ steps.build.outputs.notes }}/n/g; s/'\${{ inputs.promote }}'/$1/g"; }
work; sh $S tree 1.6.4 $RT/source.txt >/dev/null; pages; mkdir -p $T/w/out/files/2026122705 $T/w/out/channel; echo x > $T/w/out/files/2026122705/base.sfs; man $T/w/out/channel 2026122705 1.6.4.261227
step 'Publish' | sub 2026122705 > $T/p.sh; o=$(cd $T/w && PATH=$T/bin:$PATH RUNNER_TEMP=$RT GITHUB_WORKSPACE=$T/w L=fix EXT_TAG= EXT_OUTCOME=success bash -e $T/p.sh 2>&1); r=$?
g() { git -C $O show gh-pages:$1 2>/dev/null; }
ok "20. a repair is put on its own list: beta's and stable's are as they were, and it says what it was built from" "$([ $r = 0 ] && g fix/manifest.txt | grep -q '^serial 2026122705$' && g fix/source.txt | grep -q '^tree ' && g beta/manifest.txt | grep -q 2026122623 && g stable/manifest.txt | grep -q 2026122510 && echo 1)" "$o"
work; F1=$(sh $S promote 2026122705 2>/dev/null); pages; mkdir -p $T/w/iso/systools; printf 'import sys\n' > $T/w/iso/systools/stable_history.py; printf 'echo ok\n' > $T/w/iso/systools/extpromote.sh
step 'Promote beta' | sub 2026122705 > $T/q.sh; o=$(cd $T/w && PATH=$T/bin:$PATH RUNNER_TEMP=$RT GITHUB_WORKSPACE=$T/w L=$F1 bash -e $T/q.sh 2>&1); r=$?
ok "21. promoted: stable is the repair, with its signature; its own list is gone; beta as it was" "$([ $r = 0 ] && g stable/manifest.txt | grep -q '^serial 2026122705$' && [ "$(g stable/manifest.sig)" = sig-2026122705 ] && [ -z "$(g fix/manifest.txt)" ] && g beta/manifest.txt | grep -q 2026122623 && echo 1)" "$o"
}
cases; [ -n "$SCRIPT" ] || flow
[ -n "$SCRIPT$WF" ] && { echo "$((N-F))/$N"; exit $F; }
# each check taken out: what was there for it fails
mut() { cp $S $T/m.sh; sed -i "$2" $T/m.sh; cmp -s $S $T/m.sh && { ok "without $1: (nothing was taken out)" 0; return; }; o=$(SCRIPT=$T/m.sh sh "$HERE/stablefix165_t.sh" 2>&1 | grep '^FAIL' | cut -d. -f1 | tr '\n' ' '); case "$o" in *"FAIL $3 "*) r=1;; *) r=0;; esac; ok "without $1, case $3 fails" $r "$o"; }
mut "the list of what a repair may not touch" "s/^never=.*/never='^nothing\$'/" 5
mut "the page's own build proved first" 's/no "$V.s own page does not come out.*$/true/' 25
mut "the page built anew" 's/^\tpage || no "the page cannot be built.*$/\ttrue/' 23
mut "the look at links" '/bring a link/d' 5
mut "the starting point's place in main" '/was never in main/d' 7
mut "stable's version" '/it needs no repair/d' 8
mut "the comparison with what was built" '/no longer those/d' 14
mut "the order of releases" '/is not newer than/d' 15
echo "$((N-F))/$N passed"; [ $F = 0 ]
