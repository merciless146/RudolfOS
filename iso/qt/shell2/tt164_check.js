// 1.6.4 (Part 1, item 3): what tt164_steps.js found, checked (tt164sweep_t.js)
module.exports = (ok, o, errs) => {
  ok('1. the page starts under its own policy: Trusted Types there, its three policies made, nothing refused', o.has == 'object' && o.on && !o.why && o.start && !o.start.length, o.err || {has: o.has, why: o.why, start: o.start});
  const went = Object.entries(o.sinks || {none: 'went in'}).filter(([, v]) => !/Error$/.test(v)).map(([k]) => k);
  ok('2. a plain string is refused at every sink asked, and a fourth policy; none of it is in the page; each reported; ttUi\'s goes in', !went.length && o.left === 0 && o.reported >= 10 && o.ui == 'made by ttUi', {went, left: o.left, reported: o.reported, ui: o.ui});
  ok('3. every Settings page and every app opened (' + (o.pages || []).length + ' and ' + (o.apps || []).length + ')', (o.pages || []).length > 15 && !(o.pages || []).some(x => /: /.test(x)) && (o.apps || []).length > 30, {pages: o.pages, apps: (o.apps || []).length});
  ok('4. a document shown (its handler and script gone), WordPro, a page in a frame of its own, a PDF, Luau\'s worker, a lazy app, Lua', /doc/.test(o.doc || '') && !/onclick|script/.test(o.doc) && /Title/.test(o.wp || '') && o.frame == 'loaded' && /Reindeer/.test(o.pdf || '') && o.luau == 'ok' && o.lazy == 'ok' && o.lua == 'hi 42', {doc: o.doc, wp: o.wp, frame: o.frame, pdf: o.pdf, luau: o.luau, lazy: o.lazy, lua: o.lua});
  ok('5. nothing of it refused by Trusted Types, no page error naming them', o.refused && !o.refused.length && !errs.some(e => /Trusted/i.test(e)), {refused: (o.refused || []).slice(0, 12), n: (o.refused || []).length, errs: errs.filter(e => /Trusted/i.test(e)).slice(0, 5)});
};
