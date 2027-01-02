const s=require('fs').readFileSync('desktop/emu26.js','utf8'),a=s.indexOf('function emuSysOf('),b=s.indexOf('\n}',a)>0?s.indexOf('}\n',a)+1:0;
let i=s.indexOf('{',a),n=0,j=i;for(;j<s.length;j++){if(s[j]=='{')n++;if(s[j]=='}'&&!--n)break}
const f=new Function('EMU_GAMES',s.slice(a,j+1)+';return emuSysOf')('/games');
process.exit(f('HOLIDAY.RAR')===''&&f('notes.txt')===''&&f('game.sfc')==='snes'?0:1);
