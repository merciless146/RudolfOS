/* ===== 1.6.5 (offlink165; docs/plan-1.6.5.md Part 25, item 7): the one set of rules for the links in SpreadsheetPro and PresentPro: what an
   address is, which are opened, which are asked about first and which are refused. Made for SpreadsheetPro (spxh65.js, Part 17 item 2b) and
   moved here whole when PresentPro got links (pplinks165.js). An address comes from a file: it is data, shown as text, and only the kinds
   below are ever opened, only on a click or a key, never by themselves. ===== */
const OFF_LNLONG=8192;   /* longer addresses are not taken in */
/* a link from a file made safe to keep: texts only, none absurdly long; null: no link */
function offLinkOk(n){if(!n||typeof n!='object')return null;const o={};for(const k of['u','l','t']){const v=n[k];if(v==null||v==='')continue;if(typeof v!='string'||v.length>OFF_LNLONG)return null;o[k]=v}if(!o.u&&!o.l)return null;if(o.t)o.t=o.t.slice(0,255);return o}
/* what an address is, and whether it can be opened from here: {k:'web',u,site,odd} {k:'mail',to,su} {k:'place',at} {k:'file',p:[…],up,abs}
   or {k:'no',why}. Characters that do not show, or that turn the reading direction, could make an address look like another one: refused */
function offLinkKind(t,app){const no=why=>({k:'no',why}),s=String(t??'').trim(),dec=x=>{try{return decodeURIComponent(x)}catch(e){return x}};
 if(!s)return no('This link has no address.');if(s.length>OFF_LNLONG)return no('This address is too long.');if(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(s))return no('This address holds characters that do not show, so it is not opened.');
 if(s[0]=='#')return s.length>1?{k:'place',at:s.slice(1)}:no('This link has no address.');
 const web=/^https?:\/\//i.test(s)?s:/^www\.[^\s/]+\.[^\s/]/i.test(s)?'https://'+s:'';
 if(web){let x;try{x=new URL(web)}catch(e){return no('This is not a web address.')}if(!x.hostname||!safeUrl(x.href))return no('This is not a web address.');/* odd: a name before the site (https://bank.example@other.site) */return{k:'web',u:x.href,site:x.host,odd:!!(x.username||x.password)}}
 if(/^mailto:/i.test(s)){const m=/^mailto:([^?#]*)(?:\?([^#]*))?/i.exec(s),q=new URLSearchParams(m[2]||'');return{k:'mail',to:dec(m[1]).slice(0,500),su:(q.get('subject')||'').slice(0,500)}}
 if(/^\\\\|^\/\/|^file:\/\/(?!\/|localhost\/)/i.test(s))return no('This link leads to another computer, which '+app+' does not open.');
 const f=/^file:\/\/(?:localhost)?\/(.*)$/i.exec(s),sch=/^([a-z][a-z0-9+.-]+):/i.exec(s);if(sch&&!f)return no(app+' does not open '+sch[1].toLowerCase()+': links.');
 /* a file: beside the document, or on C:. Rudolf's names have no backslash */
 const bk=/^\[([^\]]+)\]/.exec(s),p=(bk?bk[1]:dec((f?f[1]:s).replace(/#.*$/,''))).split(/[\\/]+/),abs=/^[a-z]:$/i.test(p[0]);if(!f&&!abs&&p[0]==='')return no('This link leads to a file that is not on this computer.');
 const out=[];let up=0;for(const x of p){if(x===''||x=='.')continue;if(x=='..'){if(out.length)out.pop();else up++;continue}out.push(x)}return out.length?{k:'file',p:out,up,abs}:no('This link leads to a file that is not on this computer.')}
/* only what is read or looked at opens from a link; a program is started from File Explorer, never by a click in a document */
const OFF_LNDOC=/^(RSHEET|XLSX|XLSM|XLS|ODS|CSV|TSV|RDOC|DOCX?|ODT|RTF|TXT|MD|PDF|PPTX?|ODP|RDECK|PNG|JPE?G|GIF|BMP|WEBP|SVG|MP3|WAV|OGG|FLAC|M4A|MP4|WEBM|MOV|MKV|EPUB|ZIP)$/;
/* a link opened: k what offLinkKind gave (not a place: that is the app's own). o: {noun: workbook or presentation, file: its path or null, sites: the
   Set of sites said yes to in this window, made: why an address is asked about although it looks plain}. Gives 'open', 'no' (not wanted) or 'said' (it cannot be) */
async function offLinkOpen(X,k,o){if(k.k=='no'){X.info('Link',offEsc(k.why));return'said'}
 if(k.k=='mail'){emailCompose({to:k.to,subject:k.su});return'open'}
 if(k.k=='web'){/* an address put together from other cells could carry what they hold to a site, and one with a name before the site can look like another: asked about, once for each site */
  if((o.made||k.odd)&&!o.sites.has(k.site)){if(!await X.confirm('Open this link?',`It opens <b>${offEsc(k.site)}</b> in Oracle:<div style='margin:8px 0;padding:6px;background:#f3f4f6;color:#111;word-break:break-all;max-height:140px;overflow:auto'>${offEsc(k.u)}</div>${o.made?offEsc(o.made):'The part before the @ is not the site.'}`,'Open'))return'no';o.sites.add(k.site)}
  browser(k.u);return'open'}
 /* a file: beside this document, or on C: */
 if(!k.abs&&!o.file){X.info('Link',`This link leads to a file beside this ${o.noun}. Save the ${o.noun} first, in the folder where that file is.`);return'said'}
 const at=k.abs?[k.p[0].toUpperCase(),...k.p.slice(1)]:[...o.file.slice(0,-1).slice(0,k.up?-k.up:undefined),...k.p],p=[at,at.map(x=>x.toUpperCase())].find(p=>node(p)!=null),nm=offEsc(k.p.at(-1));
 if(!p){X.info('Link',`The file <b>${nm}</b> is not there.`);return'said'}if(!isDir(node(p))&&!OFF_LNDOC.test(ext(p.at(-1)))){X.info('Link',`<b>${nm}</b> is not a document or a picture. Open it from File Explorer if you know what it is.`);return'said'}
 if(!await X.confirm('Open this file?',`This link opens <b>${offEsc(pShow(p))}</b>.`,'Open'))return'no';openPath(p);return'open'}
/* an address put on the clipboard */
const offLinkCopy=(t,say)=>{const h=e=>{e.preventDefault();e.clipboardData.setData('text/plain',t)};document.addEventListener('copy',h,{once:true});const ok=document.execCommand('copy');document.removeEventListener('copy',h);if(!ok)try{navigator.clipboard.writeText(t)}catch(e){}say('Address copied')};
