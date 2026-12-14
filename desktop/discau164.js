/* 1.6.4 (docs/plan-1.6.4.md Part 18, item 3): a disc going in is recognized and its AutoPlay prompt offers the fitting app.
   devplug tells every disc it sees (its kind, its name and its mount point) and devices26.js passes it on as "rudolf-disc".
   A DVD-Video and an audio CD offer the Media Player (disc64.js's Disc view); a data disc is looked at one folder deep,
   read-only, with rudolfd's fs/list, and is offered as a disc of pictures, music or videos, or another data disc, which
   opens in File Explorer. "Always do this" keeps the choice for that kind in Settings › Devices › AutoPlay, per account
   and in the account's settings (Ask is the default; "Do nothing" turns the prompt off for a kind). Nothing here opens
   the drive, reads the disc's sectors or asks rudolfd for anything new. */
const DISC_KINDS = [['dvd-video', 'A DVD-Video disc'], ['audio', 'An audio CD'], ['pictures', 'A disc of pictures'], ['music', 'A disc of music'], ['videos', 'A disc of videos'], ['data', 'A data disc']];
const DISC_WORD = {'dvd-video': 'DVD-Video', audio: 'audio CD', pictures: 'pictures', music: 'music', videos: 'videos', data: 'data disc'};
const discKindName = k => DISC_WORD[k] || 'disc';
const DISC_EXT = {pictures: /^(jpe?g|png|gif|webp|bmp|heic|tiff?|avif)$/i, music: /^(mp3|ogg|oga|wav|flac|m4a|aac|opus|wma)$/i, videos: /^(mp4|webm|mkv|mov|avi|m4v|ogv|mpg|mpeg)$/i};
/* a data disc's kind, from what is on it: the disc's top folder, then one level into up to five of its folders */
async function discLook(path) {
  const n = {pictures: 0, music: 0, videos: 0}; let n2 = 0;
  const count = j => { for (const it of (j && j.items) || []) { if (it.dir) continue; n2++; const x = String(it.name || '').split('.').pop(); for (const k in DISC_EXT) if (DISC_EXT[k].test(x)) n[k]++ } };
  let j; try { j = await rd('fs/list?path=' + encodeURIComponent(path)) } catch (e) { return 'data' }
  count(j);
  if (!n.pictures && !n.music && !n.videos) for (const d of (j.items || []).filter(i => i.dir).slice(0, 5)) {
    try { count(await rd('fs/list?path=' + encodeURIComponent(path + '/' + d.name))) } catch (e) { }
  }
  if (!n2) return 'data';
  let best = 'data', max = 0; for (const k of ['pictures', 'music', 'videos']) if (n[k] > max) { max = n[k]; best = k }
  return best;
}
/* what may be offered for a kind of disc: the fitting app first */
function discActs(k) {
  const L = [];
  if (k == 'dvd-video') L.push(['play', 'Play the DVD']);
  if (k == 'audio') L.push(['play', 'Play the CD']);
  L.push(['open', k == 'data' ? 'Open the disc in File Explorer' : 'Open the ' + discKindName(k) + ' in File Explorer']);
  return L;
}
const discLabel = (k, dr) => (dr.label ? dr.label + ' — ' : '') + discKindName(k) + ' (' + dr.dev + ')';
function discAutoAct(k, act, dr) {
  if (act == 'play') { if (typeof mediaDisc == 'function') mediaDisc(dr.dev); return }
  if (act == 'open' && dr.path && typeof explorer == 'function') explorer({remote: {dev: dr.dev, root: dr.path, path: dr.path, label: discLabel(k, dr), ro: true}});
}
/* the choice per kind, kept with the account (Ask unless it was changed) */
const discAutoGet = () => Object.assign({}, S.autoplay || {});
function discAutoSet(k, v) { S.autoplay = Object.assign({}, S.autoplay || {}); if (!v || v == 'ask') delete S.autoplay[k]; else S.autoplay[k] = v; persistS() }
/* the prompt: the disc's kind, the apps that fit it, and "Always do this" */
let DA_OPEN = null, DA_LAST = '', DA_T = 0;
function discAutoClose() { if (DA_OPEN) { DA_OPEN.remove(); DA_OPEN = null } DA_LAST = '';   /* (answered: the same disc put in again is offered again) */ }
function discAutoAsk(k, dr) {
  discAutoClose();
  const o = document.createElement('div'); o.className = 'rmodal dap164'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-labelledby', 'dap-t');
  o.innerHTML = ttUi`<div class='rmbox' style='max-width:470px'><h3 id='dap-t'>💿 AutoPlay</h3><p class='msg dap-w'></p><div class='dap-b' style='display:flex;flex-direction:column;gap:6px'></div><label class='ck' style='display:block;margin-top:10px'><input type='checkbox' class='dap-c'> Always do this</label><div class='rmrow'><button class='n dap-n'>Do nothing</button></div></div>`;
  const what = (dr.label ? '“' + dr.label + '” is ' : 'This is ') + (k == 'audio' ? 'an audio CD' : k == 'data' ? 'a data disc' : k == 'pictures' ? 'a disc of pictures' : k == 'music' ? 'a disc of music' : k == 'videos' ? 'a disc of videos' : 'a DVD-Video disc');
  o.querySelector('.dap-w').textContent = what + '. What would you like to do?';
  const bb = o.querySelector('.dap-b'), ck = o.querySelector('.dap-c');
  for (const [id, lab] of discActs(k)) {
    const b = document.createElement('button'); b.className = 'dap-a' + (id == 'play' ? ' pri' : ''); b.dataset.act = id; b.textContent = lab;
    b.onclick = () => { if (ck.checked) discAutoSet(k, id); discAutoClose(); discAutoAct(k, id, dr) };
    bb.appendChild(b);
  }
  o.querySelector('.dap-n').onclick = () => { if (ck.checked) discAutoSet(k, 'nothing'); discAutoClose() };
  o.onkeydown = e => { if (e.key == 'Escape') { e.stopPropagation(); discAutoClose() } };
  document.body.appendChild(o); DA_OPEN = o;
  try { (bb.querySelector('.dap-a.pri') || bb.querySelector('.dap-a')).focus() } catch (e) { }
}
/* a disc going in (or another disc in the same drive): its kind, then the prompt, the chosen app, or nothing */
async function discAuto(dr) {
  if (!RD || !dr || typeof document == 'undefined') return;
  const k0 = String(dr.kind || ''), dev = String(dr.dev || '');
  if (!/^sr\d{1,2}$/.test(dev)) return;
  if (!/^(dvd-video|audio|data)$/.test(k0)) return;      /* no disc, a blank one, one Rudolf OS can read neither way: nothing to offer */
  if (k0 != 'audio' && !dr.path) return;                 /* it has files but could not be mounted: nothing to open */
  if (!USER) return;                                     /* (the sign-in screen: the disc stays for the desktop to come) */
  const k = k0 == 'data' ? await discLook(dr.path) : k0;
  if (!USER || !dr.path && k != 'audio') return;
  const want = discAutoGet()[k] || 'ask';
  if (want == 'nothing') return;
  if (want == 'play' || want == 'open') { discAutoAct(k, want, dr); return }
  const key = dev + '|' + (dr.label || '') + '|' + k;
  if (key == DA_LAST && Date.now() - DA_T < 8000) return;   /* (devplug says a disc more than once while it settles) */
  DA_LAST = key; DA_T = Date.now();
  discAutoAsk(k, dr);
}
addEventListener('rudolf-disc', e => { try { discAuto(e.detail) } catch (x) { console.warn(x) } });
/* Settings › Devices › AutoPlay: one row per kind of disc, Ask me (the default) or the app, or Do nothing */
function discAutoSec() {
  const g = discAutoGet();
  const ic = {'dvd-video': '💿', audio: '🎵', pictures: '🖼️', music: '🎵', videos: '🎬', data: '💾'};
  const rows = DISC_KINDS.map(([k, t]) => ttUi`<tr><td style='width:28px'>${ic[k] || '💿'}</td><td><label for='dak-${k}'>${t}</label></td><td style='text-align:right;white-space:nowrap'><select id='dak-${k}' data-dak='${k}' aria-label='${t}: what to do when it goes in'><option value='ask'>Ask me</option>${
    discActs(k).concat([['nothing', 'Do nothing']]).map(([id, l]) => ttUi`<option value='${id}'>${l}</option>`)}</select></td></tr>`);
  return ttUi`<h4 style='margin:12px 0 4px'>AutoPlay</h4><p class='msg' style='margin:0 0 4px'>What happens when a disc goes in. “Ask me” shows a prompt each time, with an “Always do this” box; the choice is kept with this account.</p><table class='dvt dap164s' style='width:100%;border-collapse:collapse'>${rows}</table>`;   /* (a ttUi`…`, put in devices26's) */
}
function discAutoWire(box) {
  if (!box) return;
  const g = discAutoGet(); const sels = box.querySelectorAll('select[data-dak]');
  if (!sels.length) return;
  sels.forEach(s => { s.value = g[s.dataset.dak] || 'ask'; s.onchange = () => { discAutoSet(s.dataset.dak, s.value); notify('AutoPlay', s.value == 'ask' ? 'A disc of this kind is offered a choice each time.' : s.value == 'nothing' ? 'Nothing is offered when this kind of disc goes in.' : 'The app opens by itself when this kind of disc goes in.'); } });
}
