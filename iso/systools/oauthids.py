#!/usr/bin/env python3
# Rudolf OS 1.6.5 (docs/plan-1.6.5.md Part 14, item 1b): Rudolf OS's own IDs with Google, Microsoft and Dropbox, for a release's build.
# They are the owner's to register. They are never in the repository (Google's terms: "Developer credentials may not be embedded in
# open source projects"): the GitHub secret OAUTH_CLIENTS has them, a line each, SERVICE ID [SECRET] (# begins a comment), and the
# release's build puts them in the image's /usr/share/rudolf/oauth-clients, which is empty otherwise: then Rudolf OS says that it is not
# registered with the service yet, and only "Use my own ID" signs in.
#   oauthids.py OUT      the environment's OAUTH_CLIENTS checked and written to OUT (none: OUT is not made). What is wrong is said by
#                        its line's number, never with a word of what it has: a build's log is public.
# The forms are the same as rudolfd-oauth-keep.inc's oa_shape. GPL-2.0-or-later.
import os, re, sys
FORM = {'google': r'[a-z0-9-]{7,}\.apps\.googleusercontent\.com', 'microsoft': r'[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}', 'dropbox': r'[a-z0-9]{8,40}'}

def check(text):
    """(the lines to write, what is wrong)"""
    out, bad = [], []
    for n, l in enumerate(text.splitlines(), 1):
        f = l.split()
        if not f or f[0].startswith('#'): continue
        if f[0] not in FORM: bad.append(f'line {n}: begins with none of google, microsoft, dropbox'); continue
        s = f[0]
        if any(o.split()[0] == s for o in out): bad.append(f'line {n}: {s} a second time')
        elif len(f) < 2 or len(f[1]) > 200 or not re.fullmatch(FORM[s], f[1]): bad.append(f"line {n}: not an ID of {s}'s")
        elif s == 'google' and (len(f) != 3 or not re.fullmatch(r'[!-~]{8,200}', f[2])): bad.append(f"line {n}: Google's ID needs its client secret after it (a desktop app's: no secret to keep, but its token address wants it)")
        elif s != 'google' and len(f) != 2: bad.append(f'line {n}: {s} wants no secret from an app on a computer: leave it out')
        else: out.append(' '.join(f))
    return out, bad

if __name__ == '__main__':
    out, bad = check(os.environ.get('OAUTH_CLIENTS', ''))
    if bad: print('OAUTH_CLIENTS: ' + '; '.join(bad)); sys.exit(1)
    if not out: print("no IDs of Rudolf OS's own (OAUTH_CLIENTS is empty): people sign in with an ID of their own only"); sys.exit(0)
    with open(os.open(sys.argv[1], os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w') as f: f.write("# Rudolf OS's own IDs, put in by the release's build (iso/systools/oauthids.py)\n" + '\n'.join(out) + '\n')
    print("Rudolf OS's own IDs: " + ', '.join(o.split()[0] for o in out))
