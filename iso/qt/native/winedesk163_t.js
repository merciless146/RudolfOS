// 1.6.3 (the owner's ThinkPad, 2026-12-05): Wine's shortcuts on the native desktop. Wine's installer puts both a Linux
// launcher ("Game.desktop", Type=Application) and a Windows shortcut ("Game.lnk") into the account's Desktop folder (Debian's
// ~/Desktop, linux26.js LX_SHARED). The native desktop drew them as documents, by their file names -- and, being files, an
// open was the plain file's. The page's fix is the one Native draws and opens with (deskquick63.js, oneapp59.js), so the
// shell must show the launcher as its program, not the shortcut beside it, the shortcut of its own by its name, and open the
// launcher the way the Start menu does (rudolf-debian's launch of that file: a "d-" id, never its Exec=), and go on treating
// both as files (Move to Trash takes the file away).
// Run by same_t.sh with SAME_SCRIPT=winedesk163_t.js:
//   SAME_SCRIPT=winedesk163_t.js SAME_PORT=8746 SAME_DSP=:93 sh same_t.sh OUT
const fs = require('fs'), path = require('path'), cp = require('child_process');
const [BIN, D, OUT, PORT, DSP] = process.argv.slice(2);
const W = 1920, H = 1080, BASE = 'http://127.0.0.1:' + PORT;
const KEYS = JSON.parse(fs.readFileSync(path.join(D, 'keys.json'))), PW = KEYS.Ann.pw;
const ST = require('./same_state.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
const env0 = Object.assign({}, process.env, {DISPLAY: DSP, LC_ALL: 'C.UTF-8'});
const xdo = a => cp.execSync('xdotool ' + a, {env: env0}).toString();
const R = []; const ok = (n, c, d) => { R.push(!!c); console.log((c ? 'PASS ' : 'FAIL ') + n + (d !== undefined && !c ? ' - ' + JSON.stringify(d).slice(0, 700) : '')) };
fs.mkdirSync(OUT, {recursive: true});
let NP = null, TEV = null;
function nlines(k) { try { return fs.readFileSync(path.join(D, 'state'), 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }
const nst = k => { const l = nlines(k)[0]; return l ? l.slice(k.length + 1) : null };
async function until(f, ms) { const t = Date.now(); while (Date.now() - t < (ms || 20000)) { if (await f()) return true; await wait(50) } return false }
function TEVAL() { if (!TEV) { TEV = path.join(D, 'teval'); try { fs.unlinkSync(TEV) } catch (e) {} cp.execSync('mkfifo ' + TEV) } return TEV }
async function neval(k, js) {
  const o = TEV + '.out', got = () => { try { return fs.readFileSync(o, 'utf8').split('\n').filter(x => x.startsWith(k + ' ')) } catch (e) { return [] } }, n0 = got().length;
  const fd = fs.openSync(TEV, fs.constants.O_RDWR | fs.constants.O_NONBLOCK); fs.writeSync(fd, k + ' ' + js.replace(/\n/g, ' ') + '\n'); fs.closeSync(fd);
  await until(() => got().length > n0, 8000); const r = got()[n0]; return r == null ? null : r.slice(k.length + 1);
}
const calls = () => { try { return fs.readFileSync(path.join(D, 'calls'), 'utf8') } catch (e) { return '' } };
/* the icons the shell draws: its picture's key, its kind, its name, its cell */
const icons = () => nlines('dicon').map(l => { const a = l.split(' '), t = a.slice(7).join(' ').split('|'); return {k: t[0], kind: t[1], n: t.slice(2).join('|'), c: +a[3], r: +a[4], w: +a[5]} });
const has = n => icons().some(i => i.n.toUpperCase() == n.toUpperCase());
const icon = n => icons().find(i => i.n.toUpperCase() == String(n).toUpperCase());
const at = n => { const i = icon(n); return i ? [i.c + i.w / 2, i.r + 24] : null };
const menuRow = label => { const l = nlines('cmitem').find(x => x.endsWith('|' + label)); return l ? l.split(' ').slice(1, 3).map(Number) : null };
async function rightRow(q, label) { xdo('mousemove ' + Math.round(q[0]) + ' ' + Math.round(q[1]) + ' click 3'); await until(() => menuRow(label), 6000); await wait(200); const r = menuRow(label); if (r) xdo('mousemove ' + r[0] + ' ' + r[1] + ' click 1'); else xdo('key Escape'); return !!r }
async function main() {
  ST.state(D, {}); try { fs.unlinkSync(path.join(D, 'session')) } catch (e) {}
  const env = Object.assign({}, env0, {HOME: D, RUDOLF_NATIVE_STATE: path.join(D, 'state'), RUDOLF_NATIVE_TEST_EVAL: TEVAL(), LIBGL_ALWAYS_SOFTWARE: '1', TZ: 'UTC'});
  const lg = fs.openSync(path.join(OUT, 'native.log'), 'a'); NP = cp.spawn(BIN, ['--size=' + W + 'x' + H, '--draw=soft', '--base=' + BASE], {env, stdio: ['ignore', lg, lg], cwd: D});
  await until(() => nst('signin') == '1', 40000); await wait(2000); xdo("type --delay 40 '" + PW.replace(/'/g, "'\\''") + "'"); xdo('key Return');
  await until(() => nst('user') == 'Ann' && nst('signin') == '0', 30000); await until(() => has('Task Manager'), 30000); await wait(6000);
  // the Desktop folder: Wine's two files for one program, one Windows shortcut of its own, and a .desktop that is a link
  const hex = Buffer.from('Game.desktop', 'utf8').toString('hex'), ghex = Buffer.from('Gone.desktop', 'utf8').toString('hex');
  fs.writeFileSync(path.join(D, 'deb-gone'), 'd-' + ghex + '\n');   /* (1.6.4: native_rd.py answers debian/check "missing" for it) */
  const made = await neval('do-svc', "(()=>{const hp=homePath('DESKTOP');let o=fs;hp.forEach(x=>{if(!o[x])o[x]={};o=o[x]});" +
    "o['Game.desktop']='[Desktop Entry]\\nType=Application\\nName=Game\\nExec=wine C:\\\\\\\\GAMES\\\\\\\\Game.exe\\nTerminal=false\\n';" +
    "o['Game.lnk']='data:application/x-ms-shortcut;base64,AAAA';o['Other.lnk']='data:application/x-ms-shortcut;base64,BBBB';" +
    "o['Plain.desktop']='[Desktop Entry]\\nType=Link\\nName=Plain\\nURL=https://example.com\\n';o['Gone.desktop']='[Desktop Entry]\\nType=Application\\nName=GoneApp\\nExec=/home/rudolf/.cache/ms-playwright/chrome\\n';fsSave();EXPL.forEach(f=>f());return JSON.stringify(Object.keys(deskFiles()).sort())})()");
  ok('0. the files are in the account\'s Desktop folder (the launcher, the shortcut beside it, the shortcut of its own, the link)', /Game\.desktop/.test(made || '') && /Game\.lnk/.test(made || '') && /Other\.lnk/.test(made || ''), made);
  const shown = await until(() => has('Game') && has('Other') && has('Plain.desktop'), 30000);
  ok("1. the launcher shows as its program: its Name= (\"Game\"), not the file's name", shown && icon('Game') && icon('Game').kind == 'file', {icons: icons().map(i => i.n + ':' + i.kind)});
  ok('2. the Windows shortcut beside it (Wine writes both, the same name) is not drawn', !icons().some(i => /game\.lnk/i.test(i.n)), icons().map(i => i.n));
  ok("3. the Windows shortcut on its own is drawn with its program's name, as a file", has('Other') && icon('Other').kind == 'file', icons().map(i => i.n + ':' + i.kind));
  ok('4. a .desktop that is not Type=Application stays a plain file, by its own name', has('Plain.desktop'), icons().map(i => i.n));
  // 1. opening the launcher from its icon: the Start menu's path, rudolf-debian's launch of that file
  const g = at('Game'); xdo('mousemove ' + Math.round(g[0]) + ' ' + Math.round(g[1]) + ' click --repeat 2 --delay 90 1');
  const launched = await until(() => calls().includes('d-' + hex), 15000);
  ok("5. a double-click on it starts the program through rudolf-debian, by the launcher's file (a \"d-\" id, the file's name in hex)", launched, calls().split('\n').filter(x => /launch|run/.test(x)).slice(-4));
  ok('6. ...and its Exec= line was never run from the page', !/Game\.exe|GAMES/i.test(calls()), calls().split('\n').filter(x => /Game|GAMES/i.test(x)).slice(0, 3));
  // 1.6.4: a launcher whose program is gone is drawn greyed out (the page's .gone, sent as gone), and a double-click starts nothing
  const greyed = await until(() => has('GoneApp') && nlines('dicgone').some(l => l === 'dicgone GoneApp'), 30000);
  ok('7a. (1.6.4) a launcher whose program is missing is drawn greyed out (dicgone), the others not', greyed && !nlines('dicgone').some(l => /Game|Other|Plain/.test(l)), {icons: icons().map(i => i.n), gone: nlines('dicgone')});
  const gg = at('GoneApp'); if (gg) xdo('mousemove ' + Math.round(gg[0]) + ' ' + Math.round(gg[1]) + ' click --repeat 2 --delay 90 1');
  await wait(4000);
  ok('7b. (1.6.4) ...a double-click on it starts nothing (no debian/launch of its "d-" id)', !!gg && !calls().includes('launch?id=d-' + ghex), calls().split('\n').filter(x => /launch/.test(x)).slice(-3));
  // 2. both stay files: Move to Trash on the shortcut takes the file itself away
  const o = at('Other'); const went = await rightRow(o, 'Move to Trash') && await until(() => !has('Other'), 15000);
  const gone = await neval('do-svc', "(()=>JSON.stringify({o:!deskFiles()['Other.lnk'],files:Object.keys(deskFiles()).sort(),g:/^\\[Desktop Entry\\]/.test(deskFiles()['Game.desktop']),l:!!deskFiles()['Game.lnk']}))()");
  ok('7. Move to Trash on the shortcut takes the file itself away (and the launcher and its shortcut\'s file stay as they were)', went && /"o":true/.test(gone || '') && /"g":true/.test(gone || '') && /"l":true/.test(gone || ''), {went, gone});
  NP.kill();
}
(async () => {
  try { await main() } catch (e) { ok('Native did the steps', 0, e.stack); if (NP) NP.kill() }
  try { fs.copyFileSync(path.join(D, 'calls'), path.join(OUT, 'calls.txt')) } catch (e) {}
  console.log(R.filter(x => x).length + '/' + R.length + ' passed'); process.exit(R.every(x => x) ? 0 : 1);
})();
