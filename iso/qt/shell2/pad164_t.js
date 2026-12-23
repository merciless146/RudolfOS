// 1.6.4 (docs/plan-1.6.4.md Part 28, item 1c; track C2): desktop/pad164.js alone, with made-up pads as each engine gives them.
// A. names and kinds: Chromium's "Name (STANDARD GAMEPAD Vendor: vvvv Product: pppp)" and "Name (Vendor: … Product: …)", WebKitGTK's
//    bare name (libmanette's, the kernel's input device name), the vendor-product-name form: the same name and kind for one pad.
// B. players: numbered as first seen; a pad that goes leaves a gap; a new pad does not take the number of one that went; the one
//    that went gets its number back; past four, a kept number is given; (item 4a) a pad that comes alone is player 1.
// C. padRead: a standard pad as it is; a pad no engine maps: the first twelve buttons in order, the first four axes as the sticks,
//    its last two axes (of six or more) as the d-pad; a pad with Rudolf OS's own mapping (PAD_OWN) by it.
// D. Emu reads its pads through padList and padRead (and so a pad no engine maps plays), and its on-screen pad hides for any pad.
// E. (item 1d) the system's "pad" events: "Controller connected" (name, kind, player, battery) and "Controller disconnected"
//    ("Player N's controller"), none for the first answer (controllers already there at start-up); a pad gets the number its lights
//    show; devplug's own USB notice gives way (padSaid).
//   node pad164_t.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = fs.readFileSync(path.join(__dirname, '../../../desktop/pad164.js'), 'utf8');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 600) : '')) };
let PADS = [];
const sb = {navigator: {getGamepads: () => PADS}}; vm.createContext(sb); vm.runInContext(SRC + '\nthis.T={padId,padKind,padList,padRead,PAD_OWN};', sb);
const {padId, padKind, padList, padRead, PAD_OWN} = sb.T;
const btn = (n, on) => Array.from({length: n}, (_, i) => ({pressed: on.includes(i), value: on.includes(i) ? 1 : 0}));
const pad = (index, id, o) => Object.assign({index, id, connected: true, mapping: 'standard', buttons: btn(17, []), axes: [0, 0, 0, 0]}, o || {});
// ---- A
const A = [
  ['Xbox 360 Controller (STANDARD GAMEPAD Vendor: 045e Product: 028e)', 'Xbox 360 Controller', '045e:028e', 'xbox'],
  ['Microsoft X-Box 360 pad', 'Microsoft X-Box 360 pad', '', 'xbox'],
  ['Xbox Wireless Controller', 'Xbox Wireless Controller', '', 'xbox'],
  ['DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'DualSense Wireless Controller', '054c:0ce6', 'playstation'],
  ['Sony Interactive Entertainment Wireless Controller', 'Sony Interactive Entertainment Wireless Controller', '', 'playstation'],
  ['Wireless Controller', 'Wireless Controller', '', 'playstation'],
  ['Nintendo Switch Pro Controller', 'Nintendo Switch Pro Controller', '', 'switch'],
  ['Pro Controller (Vendor: 057e Product: 2009)', 'Pro Controller', '057e:2009', 'switch'],
  ['Joy-Con (L)', 'Joy-Con (L)', '', 'switch'],
  ['HID gamepad (test) (Vendor: 1209 Product: 0c2a)', 'HID gamepad (test)', '1209:0c2a', 'other'],
  ['45e-28e-Xbox 360 Controller', 'Xbox 360 Controller', '045e:028e', 'xbox'],
  ['Generic USB gamepad', 'Generic USB gamepad', '', 'other'],
  ['', 'Game controller', '', 'other'],
];
for (const [id, name, vp, kind] of A) { const d = padId(id); ok(`A. "${id}": name "${name}", ${vp || 'no maker\'s number'}, ${kind}`, d.name == name && d.vp == vp && padKind(d) == kind, [d, padKind(d)]) }
for (const [c, w] of [['Xbox-style pad (test) (STANDARD GAMEPAD Vendor: 045e Product: 028e)', 'Xbox-style pad (test)'], ['PlayStation-style pad (test) (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'PlayStation-style pad (test)'], ['Switch-style pad (test) (Vendor: 057e Product: 2009)', 'Switch-style pad (test)']]) {
  const a = padId(c), b = padId(w); ok(`A. one pad, two engines (Chromium's id and WebKitGTK's name): the same name and kind (${b.name})`, a.name == b.name && padKind(a) == padKind(b), [a, b, padKind(a), padKind(b)]) }
ok('A. labels in words, never a maker\'s mark', JSON.stringify(vm.runInContext('PAD_KIND', sb)) == JSON.stringify({xbox: 'Xbox-style controller', playstation: 'PlayStation-style controller', switch: 'Switch-style controller', other: 'Game controller'}));
// ---- B
const X = pad(0, 'Xbox-style pad (test)'), P = pad(1, 'PlayStation-style pad (test)'), S = pad(2, 'Switch-style pad (test)');
const pl = () => padList().map(e => e.name.split('-')[0] + e.player).join(' ');
PADS = []; ok('B. no pads: an empty list', padList().length == 0);
PADS = [X]; ok('B. the first pad is player 1, its kind and label given', pl() == 'Xbox1' && padList()[0].label == 'Xbox-style controller' && padList()[0].standard === true, padList());
PADS = [X, P, S]; ok('B. two more: players 2 and 3 in the order seen', pl() == 'Xbox1 PlayStation2 Switch3', pl());
PADS = [X, null, S]; ok('B. player 2\'s pad goes: a gap, the others keep their numbers', pl() == 'Xbox1 Switch3', pl());
const N = pad(1, 'Generic gamepad (test)'); PADS = [X, N, S]; ok('B. a new pad does not take the number kept for the one that went (4, not 2)', pl() == 'Xbox1 Switch3 Generic gamepad (test)4', pl());
PADS = [X, N, S, pad(3, 'PlayStation-style pad (test)')]; ok('B. the one that went comes back (the same id, another index): number 2 again', pl() == 'Xbox1 PlayStation2 Switch3 Generic gamepad (test)4', pl());
PADS = [X, null, S, null]; PADS[4] = pad(4, 'Another pad (test)'); ok('B. past four, a kept number is given (the lowest free)', pl() == 'Xbox1 Another pad (test)2 Switch3', pl());
PADS = [Object.assign({}, X, {connected: false})]; ok('B. a pad the engine marks not connected is not listed', padList().length == 0);
PADS = [N]; ok('B. (item 4a) a pad that comes when no other is connected is player 1, not the number it had (4) or one kept for another', pl() == 'Generic gamepad (test)1', pl());
PADS = [N, P]; ok('B. ...one more beside it: the next free number', pl() == 'Generic gamepad (test)1 PlayStation2', pl());
PADS = [];  padList();
// ---- C
PADS = [];
const st = padRead({pad: pad(0, 'x', {buttons: btn(17, [0, 12, 16]), axes: [0.5, -0.25, 0, 1]})});
ok('C. a standard pad as it is (buttons 0, 12, 16; the sticks)', st.b.length == 17 && st.b[0] && st.b[12] && st.b[16] && !st.b[1] && JSON.stringify(st.ax) == '[0.5,-0.25,0,1]', st);
const raw = pad(0, 'HID gamepad (test) (Vendor: 1209 Product: 0c2a)', {mapping: '', buttons: btn(16, [0, 9, 13]), axes: [1, 0, -1, 0, -1, 1]});
const g = padRead({vp: padId(raw.id).vp, pad: raw});
ok('C. a pad no engine maps: 17 standard buttons, its first twelve in order (0 and 9 pressed), its button 12 as Home (not pressed)', g.b.length == 17 && g.b[0] && g.b[9] && !g.b[1] && !g.b[16], g);
ok('C. ...its first four axes as the sticks, its last two as the d-pad (left and down)', JSON.stringify(g.ax) == '[1,0,-1,0]' && g.b[14] && g.b[13] && !g.b[12] && !g.b[15], g);
const g4 = padRead({vp: '0079:0006', pad: pad(0, 'Four-axis pad', {mapping: '', buttons: btn(10, [4]), axes: [0, 0, 1, 0]})});
ok('C. a pad with four axes: no d-pad guessed from them, its buttons 4 as the left shoulder', g4.b[4] && !g4.b[12] && !g4.b[13] && !g4.b[14] && !g4.b[15] && g4.ax[2] == 1, g4);
PAD_OWN['1234:5678'] = {b: [1, 0, 3, 2, 4, 5, 6, 7, 8, 9, 10, 11, null, null, null, null, 12], a: [0, 1, 3, 2], hat: [4, 5]};
const go = padRead({vp: '1234:5678', pad: pad(0, 'Own (Vendor: 1234 Product: 5678)', {mapping: '', buttons: btn(13, [1, 12]), axes: [0, 0, 0.5, -0.5, 1, -1]})});
ok('C. a pad in PAD_OWN by its own table (raw 1 is A at the bottom, 12 Home; right stick swapped; hat right and up)', go.b[0] && !go.b[1] && go.b[16] && JSON.stringify(go.ax) == '[0,0,-0.5,0.5]' && go.b[15] && go.b[12], go);
delete PAD_OWN['1234:5678'];
// (the review of #1442) six axes that are two sticks and two analogue triggers: the triggers rest at -1, which is no d-pad held up and left
const six = (id, ax) => pad(0, id, {mapping: '', buttons: btn(12, []), axes: ax}), dp = () => [12, 13, 14, 15].filter(i => padRead(padList()[0]).b[i]).join();
PADS = [six('Trigger pad (test)', [0, 0, 0, 0, -1, -1])]; let t1 = dp(); PADS = [six('Trigger pad (test)', [0, 0, 0, 0, 1, -1])]; let t2 = dp(); PADS = [six('Trigger pad (test)', [0, 0, 0, 0, 0, -1])];
ok('C. two triggers at rest where the d-pad is guessed: no direction held, at rest or as they are pulled', t1 == '' && t2 == '' && dp() == '', [t1, t2, dp()]);
PADS = []; padList(); PADS = [six('Hat pad (test)', [0, 0, 0, 0, 0, -1])]; t1 = dp(); PADS = [six('Hat pad (test)', [0, 0, 0, 0, -1, -1])]; t2 = dp(); PADS = [six('Hat pad (test)', [0, 0, 0, 0, 0, 0])];
ok('C. a real d-pad there, first seen as Up is held: up, then up and left, then nothing', t1 == '12' && t2 == '12,14' && dp() == '', [t1, t2, dp()]);
// ---- D
const EMU = fs.readFileSync(path.join(__dirname, '../../../desktop/emu26.js'), 'utf8');
ok('D. Emu reads its pads through padList and padRead (each frame, the Controls window\'s "press a button", the on-screen pad)', (EMU.match(/padList\(\)/g) || []).length >= 3 && (EMU.match(/padRead\(/g) || []).length >= 2 && !/navigator\.getGamepads/.test(EMU));
const B = fs.readFileSync(path.join(__dirname, '../../../desktop/build19.py'), 'utf8');
ok('D. the page has pad164.js before Emu', /mods\.insert\(mods\.index\('emusnes26\.js'\),'pad164\.js'\)/.test(B));
// ---- E
{
  let H = null, P2 = [], asked = [];
  const NOTES = [], sb2 = {navigator: {getGamepads: () => P2}, evOn: f => { H = f }, notify: (t, b, o) => NOTES.push([t, b, o || {}]),
    dispatchEvent: () => {}, CustomEvent: function () {}, RD: {}, rd: async p => { asked.push(p); return {ok: true, pads: [{id: 'event4', player: 1, name: 'Already here (test)', vp: '1209:0c2a'}]} }, setTimeout: f => f()};
  vm.createContext(sb2); vm.runInContext(SRC + '\nthis.T={padList,padSaid};', sb2);
  ok('E. the page listens to rudolfd\'s events and asks pads/list once', typeof H == 'function' && asked.join() == 'pads/list');
  const ev = o => 'pad ' + JSON.stringify(o);
  const ps = {a: 'add', id: 'event7', player: 2, name: 'PlayStation-style pad (test)', kind: 'playstation', vp: '054c:0ce6', bus: 'usb', battery: 80, charging: true, lights: true};
  H(ev(Object.assign({}, ps, {id: 'event3', player: 3, name: 'At start-up (test)'})) + '\ndev {"a":"add","t":"usb"}');
  ok('E. the first answer (controllers already there at start-up): nothing said', NOTES.length == 0, NOTES);
  H('osd volume 40\n' + ev(ps));
  ok('E. "Controller connected": name, kind in words, player, battery and charging', NOTES.length == 1 && NOTES[0][0] == '🎮 Controller connected' && NOTES[0][1] == 'PlayStation-style pad (test) · PlayStation-style controller · Player 2 · battery 80 %, charging', NOTES);
  H(ev({a: 'add', id: 'event8', player: 1, name: 'Xbox-style pad (test)', kind: 'xbox', vp: '045e:028e', bus: 'usb', battery: null, charging: false, lights: true}));
  ok('E. no battery told: none said', NOTES[1] && NOTES[1][1] == 'Xbox-style pad (test) · Xbox-style controller · Player 1', NOTES[1]);
  H(ev({a: 'remove', id: 'event8', player: 1, name: 'Xbox-style pad (test)', kind: 'xbox', vp: '045e:028e', bus: 'usb'}));
  ok('E. "Controller disconnected": "Player 1\'s controller", quietly', NOTES[2] && NOTES[2][0] == '🎮 Controller disconnected' && NOTES[2][1] == "Player 1's controller (Xbox-style pad (test))" && NOTES[2][2].quiet === true, NOTES[2]);
  H('pad {"a":"add","id":"../x","player":1}\npad not json\n' + ev({a: 'change', id: 'event9'}));
  ok('E. lines that are not a pad\'s add or remove: nothing', NOTES.length == 3, NOTES);
  ok('E. padSaid: the maker\'s number of a pad just told (devplug\'s USB notice gives way), not another', sb2.T.padSaid('054C:0CE6') && !sb2.T.padSaid('046d:c52b'));
  P2 = [pad(0, 'Generic gamepad (test)'), pad(1, 'PlayStation-style pad (test) (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')];
  const L = sb2.T.padList().map(e => e.name + ' ' + e.player).join(', ');
  ok('E. the page\'s player numbers follow the lights: the PlayStation-style pad is 2 (its event), the other the lowest free (1)', L == 'Generic gamepad (test) 1, PlayStation-style pad (test) 2', L);
  const D = fs.readFileSync(path.join(__dirname, '../../../desktop/devices26.js'), 'utf8');
  ok('E. devices26.js: a USB "Game controller" or "Input device" waits for padSaid before its own notice', /padSaid\(v\.id\)/.test(D) && /v\.kind == 'Game controller' \|\| v\.kind == 'Input device'/.test(D));
}
console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
