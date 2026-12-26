// The game of the microphone's tests (gamemic165_t.js in Chromium, webkit/gamemic165_ci.py in Lite, native/gamemic165_t.js in Native): a page
// as the Library's games are, with the Library's own game kit (1.10.0, RG.mic) and voice.js, served at /pkg/NAME/www/ as rudolfd does.
// files(): what is served there. Its page keeps what it is told in G and answers the desktop page's {gt: NAME, a: [...]} with {gr: ...}.
// GPL-2.0-or-later.
const fs = require('fs'), path = require('path');
const LIB = process.env.RUDOLFOS_LIBRARY || path.join(__dirname, '../../../../rudolfos-library');
const KIT = path.join(LIB, 'lib/gamekit/gamekit.js'), VOICE = path.join(LIB, 'apps/rudolf-rifthelm/www/voice.js');
exports.has = fs.existsSync(KIT) && fs.existsSync(VOICE) && /RG\.mic = /.test(fs.readFileSync(KIT, 'utf8'));
exports.sandbox = 'sandbox allow-scripts allow-forms allow-modals allow-downloads allow-pointer-lock';   /* (rudolfd.c's, checked by pkgbox59_t.js) */
exports.page = `<!doctype html><meta charset=utf-8><style>html,body{margin:0;height:100%;background:#123;color:#fff;font:14px sans-serif}</style><body>the game<script src="gamekit.js"></script><script src="voice.js"></script><script>
const G = window.G = {n: 0, bad: 0, top: 0, last: 0, first: 0, ev: [], pk: 0, raw: 0, armed: null, res: {}};
RG.on('mic', m => G.ev.push(m)); const M = RiftVoice.mouth({send: (ch, n, a, last) => { if (a) G.pk++ }});
RG.mic.onsound = f => { const t = performance.now(); if (!G.first) G.first = t; G.last = t; G.n++; if (f.length != 960) G.bad++; for (const x of f) G.top = Math.max(G.top, Math.abs(x)); M.feed(f) };
/* any sound that comes another way than the port */
addEventListener('message', e => { if (e.source === parent && e.data && (e.data instanceof Float32Array || e.data.op == 'mic')) G.raw++ });
const F = {
	state: () => ({can: RG.mic.can, active: RG.mic.active, open: RG.mic.open, talking: RG.mic.talking, n: G.n, bad: G.bad, top: G.top, ms: G.last - G.first, ev: G.ev.slice(-6), pk: G.pk, raw: G.raw}),
	zero: () => { G.n = G.bad = G.top = G.pk = G.first = G.last = 0; G.ev = []; return 1 },
	on: k => { G.res[k] = null; RG.mic.on().then(r => { G.res[k] = r }); return 1 }, res: k => G.res[k] || null, off: () => { RG.mic.off(); return 1 },
	talk: y => RG.mic.talk(y), press: () => { M.turn(true); return M.press('team') }, release: () => { M.release(); return 1 },
	/* at the next click or key in the game */
	arm: k => { G.armed = k; return 1 },
	/* what the game kit does not do: the frame's own microphone, and a message of its own making */
	own: async () => { try { const s = await navigator.mediaDevices.getUserMedia({audio: true}); s.getTracks().forEach(t => t.stop()); return 'opened' } catch (e) { return e.name || 'error' } },
	ask: o => new Promise(r => { const id = 'x' + Math.random(), h = e => { if (e.data && e.data.id === id) { removeEventListener('message', h); r({ok: e.data.ok, error: e.data.error, port: !!e.ports[0]}) } }; addEventListener('message', h); parent.postMessage(Object.assign({rudolfGame: 1, id, game: 'rifthelm'}, o), '*'); setTimeout(() => r(null), 3000) }),
	go: u => { setTimeout(() => { location.href = u }, 0); return 1 }
};
const act = e => { if (e.isTrusted && G.armed) { const k = G.armed; G.armed = null; F.on(k) } }; addEventListener('mousedown', act); addEventListener('keydown', act);
addEventListener('message', async e => { const m = e.data; if (e.source !== parent || !m || typeof m.gt != 'string') return; let v; try { v = await F[m.gt](...(m.a || [])) } catch (x) { v = 'ERR ' + x } parent.postMessage({gr: m.i, v}, '*') });
RG.init('rifthelm').then(() => { setTimeout(() => F.on('early'), 11000) });
</script>`;
exports.files = u => { const m = /^\/pkg\/(rudolf-rifthelm|rudolf-other|dev-game)\/www\/(index\.html|gamekit\.js|voice\.js)$/.exec(u); if (!m) return null;
	return m[2] == 'index.html' ? {type: 'text/html; charset=utf-8', body: exports.page} : {type: 'text/javascript', body: fs.readFileSync(m[2] == 'voice.js' ? VOICE : KIT)} };
const app = (name, title, signed, o) => Object.assign({name, title, kind: 'webapp', icon: '🎲', version: '1', entry: 'www/index.html', mounted: true, signed}, o);
exports.status = {ok: true, persistent: true, installed: [app('rudolf-rifthelm', 'Rifthelm', 'library', {permissions: 'microphone'}), app('rudolf-other', 'Other Game', 'library'), app('dev-game', 'Dev Game', 'developer', {developer: 'Alex', permissions: 'saves microphone'})], available: [], sources: []};
/* put into the desktop's page: every microphone it opens is kept, with how it stands (on the prototype: WebKit lets go of what is put
   on navigator.mediaDevices itself); g(name, call, ...) asks that game */
exports.js = `window.TR=[];window.FAIL=null;if(navigator.mediaDevices){const P=MediaDevices.prototype,o=P.getUserMedia;P.getUserMedia=async function(c){if(window.FAIL)throw Object.assign(new Error('no'),{name:FAIL});const s=await o.call(this,c);TR.push(...s.getAudioTracks());return s}}
window.LIVE=()=>TR.filter(t=>t.readyState=='live').length;window.__gr={};addEventListener('message',e=>{if(e.data&&e.data.gr)__gr[e.data.gr]=e});
window.gfr=n=>[...document.querySelectorAll('iframe')].filter(f=>f.src.includes('/pkg/'+n+'/')).pop();
window.g=(n,c,...a)=>new Promise(r=>{const i='q'+Math.random(),f=gfr(n);if(!f)return r('no frame');f.contentWindow.postMessage({gt:c,a,i},'*');const t0=Date.now(),t=setInterval(()=>{if(__gr[i]||Date.now()-t0>4000){clearInterval(t);r(__gr[i]?__gr[i].data.v:'no answer')}},10)});`;
exports.inject = '<script>' + exports.js + '</script>';
if (require.main === module) process.stdout.write(JSON.stringify({has: exports.has, page: exports.page, status: exports.status, js: exports.js, sandbox: exports.sandbox, kit: KIT, voice: VOICE}));
