// Run with tools/capture.mjs in its temporary browser profile only.
import { openShop } from '../src/shop';
import { closeMenu, goToRow, menuKey } from '../src/menu';
import { equipTechnique, startingTechniques } from '../src/techniques';
import { cls } from '../src/classes';
import { readVault, saveVault } from '../src/vault';
import { clearSpecialEffects, updateSpecial } from '../src/special';
import { fusionIds } from '../src/fusion-techniques';

export default async function check() {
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
  state.parts = { meteorito:3, escama:3, pluma:3 };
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
  equipTechnique('fenix',1); equipTechnique('solNegro',2); saveVault();
  const vault = readVault(), load = startingTechniques(cls(),vault);
  ensure(load.technique==='fenix' && load.technique2==='solNegro' &&
    fusionIds.every(id=>load.learned.includes(id)) && Object.keys(vault.parts).length===0,'vault');
  const report = {};
  for (const [i,id] of fusionIds.entries()) {
    clearSpecialEffects();
    player.dancing = false;
    await cap.scene({view:'game',oni:'jefe',oniDist:2.5,settle:2,mode:i%2?'hybrid':'3d'});
    const e = enemies[0];
    e.staggerNeed = 1e9;
    e.affixes = [];
    equipTechnique(id,i%2+1);
    state.special = state.special2 = 1;
    await cap.press(i%2?'KeyP':'KeyO');
    ensure(state[i%2?'special2':'special']<1,'key '+id);
    let hits=0;
    for (let k=0;k<210;k++) {
      const hp = e.hp;
      state.time += 1/30;
      updateSpecial(1/30);
      if (e.hp<hp) hits++;
    }
    report[id]=hits;
    ensure(hits===[3,5,6,8][i],JSON.stringify(report));
  }
  clearSpecialEffects();
  return { saved:load.learned, hits:report };
}
