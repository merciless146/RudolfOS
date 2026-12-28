#!/usr/bin/env node
/* 1.6.5 (oauth165_t.sh, OA_WEB=1): Oracle's real tabs (Standard's and Native's Oracle): the real shell (iso/shell), built here as an Isolated Web App
   with a throwaway test key, started by the real rudolf-launch, its desktop a stand-in page that opens a tab for each address written to DIR/open.
   One Chromium for all of them, until DIR/stop is there.   node oauthshell.js REPO DIR CHROME   (DISPLAY set; in the test's own network namespace) */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process'), http = require('http');
const [REPO, T, CHROME] = process.argv.slice(2), PORT = 8632, wait = ms => new Promise(r => setTimeout(r, ms)); const F = require(path.join(REPO, 'iso/qt/fp/fp164_chromium.js'));
const LAUNCH = path.join(T, 'rudolf-launch'); cp.execFileSync('gcc', ['-O2', '-w', '-o', LAUNCH, path.join(REPO, 'iso/sys/rudolf-launch.c')]);
const app = path.join(T, 'shell'); cp.execFileSync('cp', ['-a', path.join(REPO, 'iso/shell'), app]);
const sj = path.join(app, 'shell.js'); fs.writeFileSync(sj, fs.readFileSync(sj, 'utf8').replace(/http:\/\/127\.0\.0\.1:8080/g, 'http://127.0.0.1:' + PORT));
const mk = path.join(REPO, 'iso/systools/mkiwa.py'), key = path.join(T, 'test.key'), swbn = path.join(T, 'shell.swbn');
const id = cp.execFileSync('python3', [mk, 'key', key]).toString().trim().split(/\s/)[0]; cp.execFileSync('python3', [mk, 'build', app, swbn, key]);
const DESK = `<!doctype html><meta charset="utf-8"><title>desk</title><body style="background:#345">desk<script>
let S=null,n=0;addEventListener('message',e=>{const m=e.data;if(m&&m.rudolfShell=='tabev'&&/^pw/.test(m.ev))fetch('/ev',{method:'POST',body:JSON.stringify(m)});if(m&&m.rudolfShell=='hello'&&e.source&&!S){S=e.source;S.postMessage({rudolfShell:'ready'},'*');fetch('/up')}});
setInterval(async()=>{if(!S)return;const u=await fetch('/cmd').then(r=>r.text()).catch(()=>'');if(!u)return;const tid='t'+(++n);
 S.postMessage({rudolfShell:'tab',op:'open',tid,url:u,part:'a1'},'*');S.postMessage({rudolfShell:'tab',op:'place',tid,r:[10,10,1050,730],vis:null,z:n},'*')},200)</script>`;
http.createServer((q, r) => {
  if (q.url == '/up') { fs.writeFileSync(path.join(T, 'up'), ''); return r.end() }
  if (q.url == '/cmd') { let u = ''; try { u = fs.readFileSync(path.join(T, 'open'), 'utf8').trim(); fs.unlinkSync(path.join(T, 'open')) } catch (e) {} return r.end(u) }
  if (q.url == '/ev') { let b = ''; q.on('data', d => b += d); q.on('end', () => { fs.appendFileSync(path.join(T, 'ev'), b + '\n'); r.end() }); return }   // (what the shell tells of passwords)
  r.setHeader('content-type', 'text/html'); r.end(DESK) }).listen(PORT, '127.0.0.1');
(async () => {
  const ctl = path.join(T, 'ctl'); cp.execFileSync('mkfifo', [ctl]);
  const args = [CHROME, '--user-data-dir=' + path.join(T, 'prof'), ...F.ORACLE.map(a => a.startsWith('--enable-features=') ? a + ',IsolatedWebAppDevMode' : a), ...F.GL, '--install-isolated-web-app-from-file=' + swbn, ...F.EXTRA, '--ignore-certificate-errors', '--no-sandbox'];
  const p = cp.spawn(LAUNCH, ['--oracle', ctl, id, ...args], {env: Object.assign({}, process.env, require(path.join(REPO, 'iso/qt/host/fixtures/chromehome.js'))(T)), stdio: ['ignore', 'ignore', fs.openSync(path.join(T, 'chrome.log'), 'w')]});
  for (let i = 0; i < 200; i++) { try { const fd = fs.openSync(ctl, fs.constants.O_WRONLY | fs.constants.O_NONBLOCK); fs.writeSync(fd, 'open 1280 800 0 0 app=browser\n'); fs.closeSync(fd); break } catch (e) { await wait(200) } }
  while (!fs.existsSync(path.join(T, 'stop'))) await wait(200);
  p.kill('SIGTERM'); await new Promise(r => { p.on('exit', r); setTimeout(r, 8000) }); process.exit(0);
})();
