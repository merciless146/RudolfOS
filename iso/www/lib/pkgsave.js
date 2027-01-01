/* Rudolf OS 1.6.5: put by rudolfd into the page of an App Store web app. A file the app saves (a link that downloads) is handed to the
   desktop, which asks or knows where it goes (desktop/appsave165.js). Opened some other way than in its window, or not answered, the
   link downloads as it would anywhere. An app may also ask itself: rudolfSave(blob, name), a promise of 'saved', 'cancelled' or 'no'. */
(function () {
	'use strict';
	if (window.parent === window || window.rudolfSave) return;
	var blobs = new Map(), wait = new Map(), n = 0, cu = URL.createObjectURL.bind(URL), ru = URL.revokeObjectURL.bind(URL), ck = HTMLAnchorElement.prototype.click;
	URL.createObjectURL = function (b) { var u = cu(b); if (b instanceof Blob) blobs.set(u, b); return u };
	URL.revokeObjectURL = function (u) { blobs.delete(u); ru(u) };
	addEventListener('message', function (e) { var m = e.data, f; if (e.source !== window.parent || !m || !m.rudolfSaved) return; f = wait.get(m.rudolfSaved); if (f) { wait.delete(m.rudolfSaved); f(String(m.r)) } });
	window.rudolfSave = function (blob, name) { return new Promise(function (res) { var id = ++n; wait.set(id, res); window.parent.postMessage({rudolfSave: 1, id: id, name: String(name || 'file'), blob: blob}, '*') }) };
	function plain(blob, name) { var a = document.createElement('a'), u = cu(blob); a.href = u; a.download = name; document.body.appendChild(a); ck.call(a); setTimeout(function () { ru(u); a.remove() }, 60000) }
	function of(a) {
		if (/^blob:/.test(a.href)) return blobs.get(a.href) || null;
		var m = /^data:([^;,]*)([^,]*),(.*)$/.exec(a.href); if (!m) return null;
		try { var s = /;base64/i.test(m[2]) ? atob(decodeURIComponent(m[3])) : unescape(m[3]), b = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return new Blob([b], {type: m[1]}) } catch (e) { return null }
	}
	function take(a) {
		if (!a.hasAttribute('download')) return false; var b = of(a), nm = a.download || 'file'; if (!b) return false;
		window.rudolfSave(b, nm).then(function (r) { if (r == 'no') plain(b, nm) }); return true;
	}
	HTMLAnchorElement.prototype.click = function () { if (!take(this)) ck.call(this) };
	document.addEventListener('click', function (e) { var a = e.isTrusted && e.target.closest && e.target.closest('a[download]'); if (a && take(a)) e.preventDefault() }, true);
})();
