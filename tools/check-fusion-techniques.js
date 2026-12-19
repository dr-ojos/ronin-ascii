// Run with tools/capture.mjs in its temporary browser profile only.
import { openShop } from '../src/shop';
import { closeMenu, goToRow, menuKey } from '../src/menu';
import { equipTechnique, startingTechniques } from '../src/techniques';
import { cls } from '../src/classes';
import { readVault, saveVault } from '../src/vault';
import { clearSpecialEffects, updateSpecial } from '../src/special';
import { fusionIds, templeBases } from '../src/fusion-techniques';
import { updateFx } from '../src/fx';

export default async function check(pictures=false) {
  const { cap, player, state, enemies } = __ronin;
  await cap.scene({view:'game', settle:4});
  const ensure = (ok, msg) => { if (!ok) throw Error(msg); };
  const confirm = () => menuKey(new KeyboardEvent('keydown',{code:'KeyE'}));
  const cta = () => document.querySelector('.shop-action .inv-cta');
  const initial = [state.technique, state.technique2].join();
  state.parts = {};
  openShop();
  goToRow('tecnica:solNegro');
  ensure(cta()?.disabled,'missing recipe');
  closeMenu();
  state.parts = { meteorito:7, escama:7, pluma:7 };
  for(const [id,base] of Object.entries(templeBases)) {
    openShop();
    goToRow('tecnica:'+id);
    ensure(cta()?.disabled && cta().textContent.includes('Aprende'),id+' missing lesson');
    confirm();
    ensure(!state.learnedTechniques.includes(id),'bypassed '+base);
    closeMenu();
    state.learnedTechniques.push(base);
  }
  for (const [i,id] of fusionIds.entries()) {
    openShop(1,!!(i%2));
    goToRow('tecnica:'+id);
    const before = JSON.stringify(state.parts);
    ensure(cta() && !cta().disabled,id+' unavailable');
    confirm();
    ensure(before===JSON.stringify(state.parts) && !state.learnedTechniques.includes(id),'confirmation');
    confirm();
    ensure(cta().disabled && state.learnedTechniques.includes(id),id+' purchase');
    const paid = JSON.stringify(state.parts);
    confirm();
    ensure(paid===JSON.stringify(state.parts),'double payment');
    closeMenu();
  }
  ensure(Object.values(state.parts).every(n=>n===0),'cost');
  ensure([state.technique,state.technique2].join()===initial,'overwrote slots');
  equipTechnique('siega',1); equipTechnique('catedral',2); saveVault();
  const vault = readVault(), load = startingTechniques(cls(),vault);
  ensure(load.technique==='siega' && load.technique2==='catedral' &&
    Object.values(templeBases).every(id=>load.learned.includes(id)) &&
    fusionIds.every(id=>load.learned.includes(id)) && Object.keys(vault.parts).length===0,'vault');
  const report = {};
  const frames = {siega:47,gemelos:51,leviatan:58,juicio:60,catedral:55};
  for(const mode of ['3d','hybrid']) for (const [i,id] of fusionIds.entries()) {
    clearSpecialEffects();
    for(let t=0;t<60;t++) updateFx(1/30);
    player.dancing = false;
    const dist=cap.VIEWS.game.dist;
    if(pictures && id in frames) cap.VIEWS.game.dist=id==='gemelos' ? 32 : id==='juicio' ? 21 : 28;
    try {
      await cap.scene({view:'game',oni:'jefe',oniDist:3.5,mode,turn:id==='gemelos' ? .94 : 0,
        at:pictures ? [620,700] : undefined, settle:pictures && !i ? 32 : 3});
    } finally { cap.VIEWS.game.dist=dist; }
    const e = enemies[0];
    e.staggerNeed = 1e9;
    e.affixes = [];
    const sides=[];
    if(id==='juicio') for(const x of [-3,3,6]) {
      const other=cap.placeOni('oni',4);
      other.g.position.x+=x;
      sides.push(other);
    }
    player.hp -= 40;
    const startHp=player.hp;
    equipTechnique(id,i%2+1);
    state.special = state.special2 = 1;
    await cap.press(i%2?'KeyP':'KeyO');
    ensure(state[i%2?'special2':'special']<1,'key '+id);
    let hits=0;
    for (let k=0;k<240;k++) {
      const hp = e.hp;
      state.time += 1/30;
      updateSpecial(1/30);
      updateFx(1/30);
      if(pictures && k===frames[id]) await cap.shot('fusion-templos/'+mode+'-'+id+'.png');
      if (e.hp<hp) hits++;
    }
    report[mode+'-'+id]=hits;
    if(id==='leviatan') ensure(player.hp-startHp===36,'healing');
    if(id==='juicio') ensure(sides.every(o=>o.hp<o.maxHp),'lost chain');
    ensure(hits===[3,5,6,8,9,13,7,6,7][i],JSON.stringify(report));
  }
  clearSpecialEffects();
  return { saved:load.learned, hits:report };
}
