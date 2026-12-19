// Run through tools/capture.mjs in its disposable Chrome profile.
import { templeMasters } from '../src/temple-grounds';
import { setSeal } from '../src/temple-seal';
import { tryTalkTemple } from '../src/temples';
import { menuKey, closeMenu } from '../src/menu';
import { TECHNIQUES } from '../src/techniques';
import { readVault } from '../src/vault';
import { scene } from '../src/renderer';
import { clearSpecialEffects, trySpecial, updateSpecial } from '../src/special';
import { updateFx } from '../src/fx';

export default async function check(pictures=false) {
  const { cap, player, state, enemies } = __ronin;
  const check = (ok,msg) => { if (!ok) throw Error(msg); };
  const key = code => menuKey(new KeyboardEvent('keydown',{code}));
  const moves = {viento:'guadanas',fuego:'aliento',agua:'geiser',rayo:'cadena',hielo:'prision'};
  await cap.scene({view:'game',settle:3});
  for (const {temple,x,z} of templeMasters) {
    const id = moves[temple.technique], row = temple.lessons.indexOf(id)+1;
    check(row>0,'missing '+id);
    setSeal(temple,false);
    player.pos.set(x,0,z);
    state.jade = TECHNIQUES[id].cost-1;
    check(tryTalkTemple() && state.menu==='temple',id+' teacher');
    for (let i=0;i<row;i++) key('ArrowDown');
    key('KeyE');
    check(!state.learnedTechniques.includes(id) && state.jade===TECHNIQUES[id].cost-1,id+' missing jade');
    state.jade++;
    key('KeyE');
    check(state.technique===id && state.jade===0,id+' purchase');
    key('KeyE');
    check(state.technique2===id && state.jade===0,id+' switch');
    closeMenu();
  }
  check(Object.values(moves).every(id=>readVault().techniques.includes(id)),'saved lessons');
  const report = {};
  const frames = {palma:135,guadanas:51,aliento:66,geiser:54,cadena:43,prision:93};
  const expected = {palma:5,guadanas:6,aliento:10,geiser:4,cadena:3,prision:4};
  for (const mode of ['3d','hybrid']) for (const [id,frame] of Object.entries(frames)) {
    clearSpecialEffects();
    for (let i=0;i<60;i++) updateFx(1/30);
    player.dancing=false;
    await cap.scene({view:'game',mode,oni:'jefe',oniDist:3.8,settle:3});
    const e=enemies[0];
    e.staggerNeed=1e9;
    e.affixes=[];
    if (id==='cadena') {
      // The second hop must span the full gap between both side targets.
      for (const x of [-3,3]) {
        const side=cap.placeOni('oni',4);
        side.g.position.x+=x;
      }
    }
    player.hp-=20; const startHp=player.hp;
    state.technique=id;
    state.special=1;
    trySpecial(1);
    const hits=[];
    for(let i=1;i<=360;i++){
      const hp=e.hp;
      state.time+=1/60;
      updateSpecial(1/60);
      updateFx(1/60);
      if(e.hp<hp) hits.push(+(i/60).toFixed(2));
      if(id==='palma' && i===264) check(e.knock.length()===0,'early push');
      if(id==='palma' && i===317) check(!scene.getObjectByName('palma-dorada'),'palm lasted over 5 s after gathering');
      if (i===264 && id==='palma') check(scene.getObjectByName('palma-dorada'),'palm vanished early');
      if(pictures && (i===frame || id==='palma' && i===253)) {
        await cap.shot('palma-templos/'+mode+'-'+id+(i===253?'-fin':'')+'.png');
      }
    }
    check(hits.length===expected[id],id+' '+JSON.stringify(hits));
    if(id==='palma' || id==='prision') check(e.knock.length()>0,id+' centre knockback');
    check(!scene.getObjectByName('palma-dorada'),'lingering palm');
    if(id==='geiser') check(player.hp-startHp===16,'healing');
    if(id==='cadena') check(enemies.slice(1,3).every(o=>o.hp<o.maxHp),'chain lost targets');
    report[mode+'-'+id]=hits;
  }
  clearSpecialEffects();
  return report;
}
