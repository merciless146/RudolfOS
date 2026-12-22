/* ===== Rudolf OS 1.6.4 (docs/plan-1.6.4.md Part 19, item 6): "Restart to bring sound back" =====
   On the ThinkPad T14 Gen 1 AMD the speakers' HD Audio chip often does not answer after a start from fully off ("no codecs initialized"),
   and no software reset reaches it (unbind and bind, D3hot, PCI remove and rescan: the development link's tests of 2026-12-22); a
   Restart brings it back. The owner chose (2026-12-22) a one-click button over an automatic restart: usr/lib/rudolf/sound codec-check
   writes "sound nochip BOOTID" to rudolfd's events when the chip still does not answer, and keeps a marker that every events answer
   carries ("sound": core25.js's loop; the native desktop's service page asks once at sign-in). Each account is told once per start: a
   notification with its own button (shell25.js opt.button), which restarts through the Power dialog's own Restart (core25.js
   shutdownDlg: unsaved work asked about as there, power63.js), or on the native desktop through the shell's own (op "pwr": its Power
   dialog's Restart). Nothing restarts without the person's click. Its sender is Settings (where the sound's settings are: there is no
   Sound app, and the system's own white deer would not show on the white pop-up). */
const SNDC={id:'',shown:''};
const SNDC_T='No sound from the speakers',SNDC_B='The sound chip did not start with the computer. A restart usually brings it back.',SNDC_L='Restart to bring sound back';
const sndChipKey=()=>'bd95sndchip:'+uid();
/* the restart: the Power dialog's Restart, pressed for the person who pressed the button */
function sndChipRestart(){
 if(typeof ONEAPP!='undefined'&&ONEAPP&&typeof oaNative=='function'&&oaNative()){oaPost({op:'pwr',a:'reboot'});return}
 if(typeof RD=='undefined'||!RD||typeof shutdownDlg!='function')return;
 shutdownDlg();const o=[...document.querySelectorAll('.rmodal')].at(-1),b=o&&o.querySelector("button[data-a='reboot']");if(b)b.click()}
NCBTN.sndrestart=sndChipRestart;
/* (v: "nochip ID" from an events answer, or the ID from the event's line) */
function sndChipSeen(v){const m=/^(?:nochip )?([0-9a-f-]{8,40})$/.exec(String(v||'').trim());if(!m)return;SNDC.id=m[1];sndChipShow()}
function sndChipShow(){const id=SNDC.id;if(!id||typeof USER=='undefined'||!USER)return;const k=sndChipKey();if(SNDC.shown==k+' '+id||ld(k,'')==id)return;
 SNDC.shown=k+' '+id;svj(k,id);
 try{window.__notifCentre.add(SNDC_T,SNDC_B,{kind:'error',app:'settings',toast:15000,button:{label:SNDC_L,id:'sndrestart'}})}catch(e){console.warn(e)}}
evOn(t=>{const m=/^sound nochip ([0-9a-f-]{8,40})$/m.exec(t||'');if(m)sndChipSeen(m[1])});
(function(){const o=window.__afterLogin;window.__afterLogin=()=>{o&&o();setTimeout(sndChipShow,1500)}})();
/* (the native desktop: no page asks for events, the shell does; its service page asks once, at sign-in, for what this start already said) */
if(typeof RD!='undefined'&&RD&&typeof OA_SVC!='undefined'&&OA_SVC)setTimeout(async()=>{try{const e=await rd('events');if(e&&e.sound)sndChipSeen(e.sound)}catch(x){}},3000);
