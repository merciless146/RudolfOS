// 1.6.4 Part 26, item 1: Emu's NES core (FCEUmm, built to WebAssembly with Emu's libretro frontend iso/sys/emu/lr_api.c by
// iso/systools/mkemu.sh) plays a made-up program (nesrom.js, never a game) through the same exports emu26.js uses: the
// picture red, a tone, player 1's A turns it green, the battery memory kept and read back at the next start, a save state
// written and loaded. Node only: the WASI calls a game from memory needs are none, so each answers "not supported" as
// emu26.js's do for calls it does not give.
//   node nescore164_t.js FCEUMM.WASM
const fs = require('fs'); const nesRom = require('./nesrom.js');
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 300) : '')) };
const wasm = new WebAssembly.Module(fs.readFileSync(process.argv[2]));
const start = (save, name) => {
  let mem; const W = {fd_prestat_get: () => 8, proc_exit: c => { throw new Error('exit ' + c) }, fd_write: (fd, iov, n, nw) => { const d = new DataView(mem.buffer); let t = 0;
    for (let i = 0; i < n; i++) t += d.getUint32(iov + 8 * i + 4, true); d.setUint32(nw, t, true); return 0 }};
  const inst = new WebAssembly.Instance(wasm, {wasi_snapshot_preview1: new Proxy(W, {get: (o, k) => o[k] || (() => 52)})});
  const X = inst.exports; mem = X.memory; X._initialize && X._initialize();
  X.lr_formats(7); X.lr_init();
  if (name) { const t = Buffer.from(name); new Uint8Array(mem.buffer, X.lr_alloc(t.length), t.length).set(t); X.lr_name(t.length) }
  const rom = nesRom(); new Uint8Array(mem.buffer, X.lr_alloc(rom.length), rom.length).set(rom);
  const loaded = X.lr_load(rom.length, 0);
  if (save) { const n = X.lr_save_size(); new Uint8Array(mem.buffer, X.lr_save_ptr(), n).set(save.subarray(0, n)) }
  const px = () => { const p = new Uint8Array(mem.buffer, X.lr_pixels(), X.lr_w() * X.lr_h() * 4), i = ((X.lr_h() >> 1) * X.lr_w() + (X.lr_w() >> 1)) * 4; return [p[i], p[i + 1], p[i + 2]] };
  const run = (n, buttons) => { let snd = []; for (let i = 0; i < n; i++) { X.lr_input(0, buttons || 0, 0, 0, 0, 0); X.lr_frame();
    const s = new Int16Array(mem.buffer, X.lr_sound(), X.lr_samples() * 2); snd.push(...s.filter((v, j) => !(j & 1))) } return snd };
  const sram = () => Buffer.from(new Uint8Array(mem.buffer, X.lr_save_ptr(), X.lr_save_size()));
  return {X, mem, loaded, px, run, sram} };

const a = start(); ok('1. the core takes the program from memory (it asks for a path in general, and for .nes files says data will do: lr_api.c\'s extended game info)', a.loaded == 1, {loaded: a.loaded, path: a.X.lr_need_path()});
const snd = a.run(60);
ok('2. 60 frames: 256 x 224 (the core leaves out the 8 lines at the top and bottom a television hid), NTSC timing', a.X.lr_w() == 256 && a.X.lr_h() == 224 && Math.abs(a.X.lr_fps() - 60.1) < 0.1, {w: a.X.lr_w(), h: a.X.lr_h(), fps: a.X.lr_fps()});
const red = a.px(); ok('3. the picture is the red the program sets', red[0] > 150 && red[1] < 90 && red[2] < 90, red);
const rate = a.X.lr_rate(), last = snd.slice(-Math.round(rate / 10)), lo = Math.min(...last), hi = Math.max(...last);
let cross = 0; for (let i = 1; i < last.length; i++) if ((last[i - 1] < (lo + hi) / 2) != (last[i] < (lo + hi) / 2)) cross++;
const hz = cross / 2 * 10; ok('4. sound: a square wave of about 440 Hz', rate >= 32000 && rate <= 48000 && hi - lo > 2000 && hz > 400 && hz < 480, {rate, lo, hi, hz});
a.run(5, 1 << 8); const green = a.px(); ok('5. player 1\'s A (RetroPad bit 8) held: green', green[1] > 150 && green[0] < 150, green);
a.run(5); ok('6. A let go: red again', a.px()[0] > 150 && a.px()[1] < 90, a.px());
const s1 = a.sram(); ok('7. battery memory: 8 KB, the program\'s mark written ($6000 \'R\', $6001 still 0)', s1.length == 8192 && s1[0] == 0x52 && s1[1] == 0, [s1.length, s1[0], s1[1]]);
const n = a.X.lr_state_save(); const st = Buffer.from(new Uint8Array(a.mem.buffer, a.X.lr_buf(), n));
a.run(5, 1 << 8); const g2 = a.px();
new Uint8Array(a.mem.buffer, a.X.lr_alloc(st.length), st.length).set(st); const back = a.X.lr_state_load(st.length); a.run(1);
ok('8. a save state written (taken while red), then loaded after A turned it green: red again', n > 1000 && g2[1] > 150 && back && a.px()[0] > 150 && a.px()[1] < 90, {n, g2, back, px: a.px()});
const b = start(s1); b.run(10); const s2 = b.sram();
ok('9. a second start with that battery memory: the program read it back ($6001 \'R\')', s2[1] == 0x52 && s2[0] == 0x52, [s2[0], s2[1]]);
const e = start(null, 'Made Up (E).nes'); e.run(2); const u = start(null, 'Made Up (U).nes'); u.run(2);
ok('10. the game\'s file name given (lr_name): "(E)" in it plays at PAL\'s 50 frames a second, "(U)" at 60', e.loaded && Math.abs(e.X.lr_fps() - 50) < 0.2 && Math.abs(u.X.lr_fps() - 60.1) < 0.1, [e.X.lr_fps(), u.X.lr_fps()]);
ok('11. the core is the size measured (under 2.5 MB)', fs.statSync(process.argv[2]).size < 2.5e6, fs.statSync(process.argv[2]).size);
console.log(`${R.filter(x => x).length}/${R.length} passed`); process.exit(R.every(x => x) ? 0 : 1);
