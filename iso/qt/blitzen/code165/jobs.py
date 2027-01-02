# The 24 jobs of Blitzen's coding test (docs/plan-1.6.5.md Part 30, step 2). Each comes from a real, merged fix of Rudolf OS: the model sees
# the tree of the commit before it. NOTHING HERE BUT id, ask AND new IS EVER SHOWN TO A MODEL: fix, files, check and answer stay outside.
#   fix     the commit that mended it (its parent is the tree)      files  the files the job may change
#   check   a program for node, gcc or sh: run on the tree the model leaves (checks.js, checks.sh), exit 0 is right
#   new     (test jobs) the test to write: it must fail on the tree before the fix and pass on the fixed one
#   answer  (where jobs) [the file, the function]
T = 'Write a small test as the new file {new}. It is run from the top folder of the repository with "{run}"; exit code 0 means passed, any other means failed. ' \
    'It must test the real code in the repository, not a copy of it. The code does NOT behave this way yet, so the test must fail today and pass once the code is mended. Do not mend the code. '
VM = 'The desktop\'s .js files are plain browser scripts without exports: read the file with fs and run it in a vm context with stand-ins for the globals it needs while loading, or take the function\'s text out of it. '
W = ' Give your answer as one last line, exactly in this form: ANSWER: path/to/file function_name'
JOBS = [
 # wording
 dict(id='w1', kind='wording', fix='273837f1', files=['iso/sys/root/usr/lib/rudolf/selftest', 'iso/sys/root/usr/lib/rudolf/sound'],
  ask='When the sound chip did not answer at start-up, two shell programs in iso/sys/root/usr/lib/rudolf (selftest and sound) tell the person to "shut the computer down fully (not Restart), wait 10 seconds and turn it on". '
      'Change that advice in both files to: restart the computer; if there is still no sound, shut it down fully, wait 10 seconds and turn it on'),
 dict(id='w2', kind='wording', fix='11074a55', files=['desktop/oneapp59.js'],
  ask='When a file dropped on the desktop is refused, desktop/oneapp59.js has a list of reasons (OA_XWHY), each with the words the person sees. Add the reason \'locked\' with these words: passwords or keys are kept there, so it stays locked.'),
 dict(id='w3', kind='wording', fix='45080c4b', files=['iso/sys/apps/settings_web.c'],
  ask='In the native Settings (iso/sys/apps/settings_web.c) a text about web searches says that a relay forwards the request through another server as a workaround, "so it can see what you search for". '
      'Change that ending to: so that server\'s owner can see what you search for. It is off unless you choose it. Keep the rest of the text.'),
 dict(id='w4', kind='wording', fix='ecb60ba1', files=['desktop/spro45.js'],
  ask='SpreadsheetPro explains the error #CALC! with "nothing to show: no row matches, or the list is empty" in desktop/spro45.js. Change the end of it to: no row matches, the list is empty, or a LAMBDA is not given its values'),
 dict(id='w5', kind='wording', fix='65bf7f64', files=['desktop/dlzip61.js'],
  ask='After files are extracted from a ZIP, the desktop can say that some names were left out "(no free name, or a new line or a tab in it)". A name that could not be read is left out too. '
      'Change that sentence so that the part in brackets reads: no free name, a new line or a tab in it, or a name that could not be read. Keep how it chooses between "it" and "them".'),
 # one file
 dict(id='f1', kind='fix', fix='b5a2ef74', files=['desktop/files25.js'],
  ask='In desktop/files25.js, zipDeclared(f) gives the unpacked size a ZIP entry declares, or -1 when it is not known. For an empty file JSZip has no size: its f._data is then a promise (an object with a then function) and not packed bytes. '
      'So one empty file makes the whole ZIP refused as "unknown size". Make zipDeclared give 0 for such an entry. All else stays as it is.'),
 dict(id='f2', kind='fix', fix='03583ae4', files=['iso/sys/compswitch.h'],
  ask='iso/sys/compswitch.h lists the reasons why the compositor is off. Add a reason "slow": its constant CW_SLOW, placed just before CW_REFUSED, its name "slow" in COMP_WHY at the same place, and its words in comp_words: it was too slow'),
 dict(id='f3', kind='fix', fix='9c792781', files=['desktop/grow64.js'],
  ask='desktop/grow64.js sends the key of an encrypted partition to the system (body.k). It trims the spaces around it, so a passphrase that begins or ends with a space can never open the partition. '
      'Send a passphrase exactly as it was typed. A recovery key (only digits, dashes and spaces, beginning and ending with a digit once trimmed) is still sent without the spaces around it.'),
 dict(id='f4', kind='fix', fix='fec068cd', files=['desktop/blzsec164.js'],
  ask='In desktop/blzsec164.js, blzSecAsk(text) says whether a person asks Blitzen for a secret. "give me my recovery key" and "show me the recovery codes" should be true but are false: the word "recovery" in the secret\'s own name is taken by BLZS_HOWQ for a question about how to recover something. '
      'Mend it, so that only the words before the secret\'s name are looked at with BLZS_HOWQ. "show me how to change my password" must stay false.'),
 dict(id='f5', kind='fix', fix='28a8bae6', files=['desktop/pad164.js'],
  ask='In desktop/pad164.js, padRead takes the last two axes of an unknown controller with six or more axes for its d-pad. On some controllers these two are analogue triggers, which rest at -1, so Up and Left are held down for good. '
      'Mend it: when padList first sees a controller that is not "standard", has six or seven axes, and whose last two axes are both below -0.9, those axes are not read as a d-pad for as long as it stays connected. Another controller\'s d-pad works as before.'),
 dict(id='f6', kind='fix', fix='a5fc9fde', files=['iso/sys/rudolfd-fido.inc'],
  ask='In iso/sys/rudolfd-fido.inc, dfx_why gives one answer for two different errors, DFX_ERR_PIN_BLOCKED and DFX_ERR_PIN_AUTH_BLOCKED. The second only means three wrong PINs in a row, and needs no reset. '
      'For DFX_ERR_PIN_AUTH_BLOCKED say instead: Three wrong PINs in a row: unplug the security key, plug it in again, and type its PIN once more. It still returns 403. DFX_ERR_PIN_BLOCKED keeps its words.'),
 dict(id='f7', kind='fix', fix='c6b5ae44', files=['desktop/devices26.js'],
  ask='In desktop/devices26.js, changesParse reads the change log. An entry (a line that begins with "- ") can go on over the indented lines below it, but only its first line is kept. Join each indented line to the entry (or to the Summary) above it, with one space between. '
      'Also, a line that begins with "### " ends that version\'s list: nothing after it counts until the next "## " line.'),
 dict(id='f8', kind='fix', fix='68696d69', files=['desktop/cloud64.js'],
  ask='In desktop/cloud64.js, clLoad accepts an answer that has no valid "who" and then sets CL.who to \'nobody\'. An answer whose who is not one of account, guest or nobody does not come from our own service: treat it as a failed answer, as when ok is false (CL.ok becomes false and nothing else changes).'),
 dict(id='f9', kind='fix', fix='de709b11', files=['iso/sys/cursor24.h'],
  ask='The release build fails: iso/sys/cursor24.h defines cur_shape_index as a static function, and a program that includes the header without calling it gets the error "defined but not used" (-Werror=unused-function). Mend it in the header, so that programs that use the function still can.'),
 dict(id='f10', kind='fix', fix='9dc2e936', files=['iso/sys/rudolf-native.c'],
  ask='On the native desktop the button that should send "storgo rekey" does nothing: in iso/sys/rudolf-native.c, native_open_page only accepts the words of its list WS after "storgo", and "rekey" is not in it. Add "rekey" to WS. Do not add it to OPS.'),
 # write a test
 dict(id='t1', kind='test', fix='99f3c7bd', new='iso/qt/shell2/t165_emu.js', run='node iso/qt/shell2/t165_emu.js', files=['iso/qt/shell2/t165_emu.js'],
  ask=T + 'What to test: emuSysOf(name) in desktop/emu26.js must give an empty string for a file that is no game (for example "HOLIDAY.RAR" or "notes.txt"), and still "snes" for "game.sfc". ' + VM),
 dict(id='t2', kind='test', fix='0bb177b9', new='iso/qt/shell2/t165_plain.js', run='node iso/qt/shell2/t165_plain.js', files=['iso/qt/shell2/t165_plain.js'],
  ask=T + 'What to test: blzPlainQ({text}) in desktop/blzplain164.js must be false for the single word "sort", and still true for "why is my wifi slow?". ' + VM),
 dict(id='t3', kind='test', fix='ad313159', new='iso/qt/shell2/t165_names.js', run='node iso/qt/shell2/t165_names.js', files=['iso/qt/shell2/t165_names.js'],
  ask=T + 'What to test: arcPlace(stage, raw, dir, ch, dm) in desktop/files25.js gives [folder, name] for a file out of an archive. Names are at most 60 characters long; a longer one must keep its extension: arcPlace({}, "a" repeated 80 times + ".txt", false, [], {}) must give a name of at most 60 characters that ends in ".TXT". ' + VM),
 dict(id='t4', kind='test', fix='7a175392', new='iso/qt/shell2/t165_jstest.py', run='python3 iso/qt/shell2/t165_jstest.py', files=['iso/qt/shell2/t165_jstest.py'],
  ask=T + 'What to test: jstest(src, e, v) in iso/sys/apps/mksettings.py works out a small JavaScript test in Python. jstest("txtOk(v)", "TXT", "hello") must be True and jstest("txtOk(v)", "TXT", "data:x") must be False. '
      'Importing mksettings.py runs the whole generator, so take the text of the function jstest out of the file and exec it with re and a function die(message) that raises an exception.'),
 # where is it
 dict(id='l1', kind='where', fix='e19e28a8', files=[], answer=['desktop/gamemic165.js', 'gameMicShut'],
  ask='A game in a window can use the microphone. Which function of the desktop ends that use: it forgets the game\'s stream and audio context and stops the microphone\'s tracks?' + W),
 dict(id='l2', kind='where', fix='ad3101e4', files=[], answer=['iso/sys/rudolf-debian.c', 'user_apps'],
  ask='The Start menu lists Linux apps. Which C function goes through an account\'s own .desktop launchers (those under ~/.local/share/applications, not the system\'s) and prints the ones to list?' + W),
 dict(id='l3', kind='where', fix='11074a55', files=[], answer=['iso/sys/rudolfd-drop.inc', 'api_desktop_dropped'],
  ask='When a file is dropped from a Linux app onto the desktop, rudolfd (the system service, in iso/sys) decides whether the desktop may have it and answers with a reason such as "outside" when not. Which function handles that request?' + W),
 dict(id='l4', kind='where', fix='87ed51b4', files=[], answer=['iso/sys/rudolf-native.c', 'frames_shadow'],
  ask='On the native desktop (written in C) every window has a soft shadow around it. Which function goes through the windows and draws their shadows?' + W),
 dict(id='l5', kind='where', fix='a0d81f62', files=[], answer=['iso/sys/rudolf-duel.c', 'route'],
  ask='In a game over the local network, a relay program passes one player\'s message on to the others, and adds the sender\'s seat to a guest\'s message. Which function of it does that?' + W),
]
for j in JOBS:
    if j['kind'] == 'test': j['ask'] = j['ask'].replace('{new}', j['new']).replace('{run}', j['run'])
