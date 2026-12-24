/* ===== Rudolf OS 1.6.2 (docs/plan-1.6.2.md Part 30): two-player Library games on a home network, the desktop's side.
   A game page cannot take connections, so while a player hosts, Rudolf OS runs the LAN game relay on this computer
   (rudolfd's duel/ requests: rudolf-duel as the account's own user, the firewall's port open to the local network only
   while it runs, announced by multicast DNS) and the other computer finds it. The game asks through the game kit
   (rudolfos-library lib/gamekit 1.3.0: RG.lan), whose messages games58.js hands here:
     lanHost {ver} -> {url, code, name, seats}  (seats, 1.6.4: the most players it can hold; 4 before) the relay started for this game (the game kit's id) and version
     (both take room, 1.6.4: which of the app's games it is for)
     lanFind       -> {games}            this game's duels hosted on the network (name, url, code, ver)
     lanStop       -> {}                 stopped (it also stops by itself when the duel ends)
   The relay speaks the Library relay's protocol (rudolfos-library docs/duel-protocol.md) with one room.
   Only the project's own Library apps (signed by the Library) may: an outside developer's app is refused. On Standard,
   Lite and Native alike (Native's game windows are this page). ===== */
window.__duel62=1;
const DUEL_ERR=e=>String(e&&e.message||e||'').slice(0,300)||'Rudolf OS couldn’t do that.';
async function gameLanOp(m,at,reply){
 if(at.f.dataset.dev=='1')return reply({ok:false,error:'Games from outside developers can’t host on the network.'});
 if(!RD)return reply({ok:false,error:'This needs Rudolf OS itself (the bootable disc, a USB drive or the hard disk).'});
 /* (1.6.4) an app with two games in it (Rifthelm and its ground game, Flashpoint, which share a game kit id and so their
    saves) says which one the room is for: hosted and found apart, so neither is offered the other's rooms */
 if(m.room!=null&&!/^[a-z][a-z0-9-]{1,23}$/.test(m.room))return reply({ok:false,error:'bad room'});
 const game=encodeURIComponent(m.room||m.game);   /* (the game kit's id, checked by games58.js) */
 try{
  if(m.op=='lanHost'){const v=String(m.ver||'');if(!/^[0-9A-Za-z.+-]{1,20}$/.test(v))return reply({ok:false,error:'bad version'});
   const r=await rdPost('duel/host?ver='+encodeURIComponent(v)+'&game='+game);return reply({ok:true,url:r.url,code:r.code,name:r.name,seats:Math.min(64,Math.max(2,r.seats|0||4))})}
  if(m.op=='lanFind'){const r=await rd('duel/find?game='+game);return reply({ok:true,games:(r.games||[]).slice(0,32)})}
  if(m.op=='lanStop'){await rdPost('duel/stop');return reply({ok:true})}
 }catch(e){return reply({ok:false,error:DUEL_ERR(e)})}
 reply({ok:false,error:'unknown op'})}
