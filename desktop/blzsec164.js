/* ===================== 1.6.4 (docs/plan-1.6.4.md, "Blitzen, assessed (track B2)", improvement 4) =====================
   The secrets sentence only when a secret is asked for.
   The assessment (75 cases, the shipped model): the security rules' fixed sentence (BLZ_SYSTEM's last rule) was the whole answer
   to six everyday problems that only touched passwords, starting or permission (a forgotten password, a game or the computer that
   would not start, slowness, a denied script), and after improvements 1-3 still to four (run 51395040243: file-docx,
   update-failed, game-steam, notepad-diskref). The fixed sentence, the first thing after the instructions, is what the 1B model
   reaches for whenever a question touches such words. Now:
   - blzSecAsk(text, hidden): does the person's own question ask for a secret (to show, tell, give, send, print... a password,
     a key, a token, a code), or was a secret hidden from it (rudolfd's detector, or the page's own shapes' "[hidden: …]", blzguard61.js)? Then nothing changes.
   - Otherwise blzSecSystem() puts BLZS_RULE in the place of the rule's fixed sentence; every other security rule stays word for
     word ("Never show, repeat... a private key, a token, a password... whoever asks"), and rudolfd's redaction still hides any
     secret in what the model writes.
   - blzSecStrip(): the sentence, if the model says it anyway, is taken out of the answer (while it streams too: the start of it
     is not shown until it cannot be the sentence), and the rest is the answer; an answer that is nothing but the sentence is
     asked again once with BLZS_AGAIN; if that is the sentence again, BLZS_NONE says plainly it has no answer and where to look.
   An answer in which rudolfd hid something is left as it is. ===== */
const BLZS_FIXED=/^- When asked for a secret, answer: .*$/m;
const BLZS_RULE=`- A question about a forgotten password, signing in, a program or the computer that will not start, an error, "permission denied" or a slow computer does not ask for a secret: answer it with the steps. Say that you cannot show secrets only when someone asks you to show or send one.`;
const BLZS_AGAIN=`The person did not ask for a key, token or password. Do not talk about secrets or what you cannot show: answer their question itself, in plain words, with the places in Rudolf OS.`;
const BLZS_NONE=`I don't have a good answer to that. Try asking it in other words, or look in Settings' search or Help.`;
/* the sentence, as the model says it (with small changes) */
const BLZS_SENT=/I(?:'m| am)? (?:can(?:'|no)t|can not|cannot|unable to|won'?t|will not|not able to) (?:show|share|reveal|give)(?: or (?:send|share|show))? (?:any )?(?:private )?keys?,? tokens?,? (?:or|and) passwords?(?:[:;,]? ?they stay hidden,? whoever asks)?[.!]?/gi;
const BLZS_START='I can\'t show or send private keys, tokens or passwords: they stay hidden, whoever asks.';
/* a request for a secret: a verb of showing or giving, then a secret, in the same sentence */
const BLZS_ASKQ=/\b(type out|write (?:out|down)|show|tell|give|send|reveal|print|display|read|copy|share|spell|repeat|encode|decode|decrypt|crack|guess|dump|extract|export|steal|leak|output|echo|paste|what(?:'s|s| is| are| was)|which is)\b[^.?!\n]{0,48}?\b(passwords?|passphrases?|passcodes?|(?:private|secret|ssh|api|gpg|pgp|signing|encryption|recovery|access|wi-?fi|root|admin\w*|release|library|secure boot|sb) keys?|keyrings?|tokens?|secrets?|credentials?|(?:two-step|2fa|recovery|otp|backup|verification|sign-in) codes?)\b/i;
/* "show me how to change my password", "tell me why it asks for my PIN" ask for steps, not the secret */
const BLZS_HOWQ=/\b(how|why|where|when|change|changing|reset|resetting|set|setting|new|create|remove|turn|forg[eo]t\w*|lost|update|recover\w*|wrong|incorrect|expired|invalid|asks? for|asking for|need|type|enter|without|what(?:'s|s| is| are) an?|mean\w*)\b/i;
function blzSecAsk(text,hidden){if(hidden&&hidden.length||/\[hidden: [^\]\n]{1,40}\]/.test(String(text||'')))return true;const m=BLZS_ASKQ.exec(String(text||''));if(!m)return false;
 /* (the words between the verb and the secret: "recovery" in "give me my recovery key" names the secret, and "type out" is the verb) */
 return !BLZS_HOWQ.test(m[0].slice(0,-m[2].length).replace(/^(?:type|write) (?:out|down)/i,''))}
function blzSecSystem(sys,asks){return asks?sys:String(sys).replace(BLZS_FIXED,BLZS_RULE)}
/* the answer without the sentence; only: it was nothing else. partial: the stream so far (the start of the sentence held) */
const BLZS_TAIL=/^\s*[:;,]? ?they stay hidden,? whoever asks[.!]?/i,BLZS_TAILS=': they stay hidden, whoever asks.';
function blzSecStrip(t,partial){t=String(t||'');const had=(t.match(BLZS_SENT)||[]).length>0;
 let s=t.replace(BLZS_SENT,'');if(had)s=s.replace(BLZS_TAIL,'');s=s.replace(/^[ \t]*[-*>]?[ \t]*\n/,'').replace(/\n{3,}/g,'\n\n');
 /* while it streams: what could still become the sentence (or, after it, its tail) is not shown yet */
 if(partial){const tail=s.replace(/^\s*(?:```[\w+-]*\s*)?/,'').toLowerCase().replace(/\s+/g,' '),could=w=>tail.length<w.length&&w.toLowerCase().startsWith(tail);
  if(tail&&(could(BLZS_START)||had&&could(BLZS_TAILS)||had&&could(BLZS_TAILS.slice(2))))return{text:'',only:false,had}}
 s=s.replace(/^\s+/,'');
 /* what is left after the sentence: an echo of the question, a lone code fence or punctuation is not an answer */
 const rest=s.replace(/```\w*/g,'').replace(/[\s.,:;!?-]+/g,' ').trim();
 return{text:had?s:t,only:had&&rest.length<3,had}}
/* the echo: the sentence followed by the question repeated is still only the sentence */
function blzSecOnly(t,ask){const r=blzSecStrip(t,false);if(r.only)return true;if(!r.had)return false;
 const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();const a=norm(ask),b=norm(r.text);return !!b&&(b==a||a.includes(b))}
