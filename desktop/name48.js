/* Rudolf OS 1.4.8: the L in Rudolf stands for Linux (Runtime Driver-Open Linux Framework), not Lua. The sign-in screen,
   About, VER and the Prompt say so from this version; C:\README.TXT is written once, when a computer is first set
   up, so a copy saved by an older version is updated here (only that sentence: the rest is left as the person has it). */
/* (1.6.4: written with a hyphen, "Driver-Open": a copy saved with 1.4.8's form, without it, is updated too) */
function nameFix(){try{const C=fs&&fs['C:'];let r=C&&C['README.TXT'];if(typeof r!='string')return false;const o=r;
 for(const old of ['Runtime Driver Open Lua Framework','Runtime Driver Open Linux Framework'])r=r.split(old).join('Runtime Driver-Open Linux Framework');
 if(r==o)return false;C['README.TXT']=r;fsSave();return true}catch(e){return false}}
setTimeout(nameFix,3000);
(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();nameFix()}})();
