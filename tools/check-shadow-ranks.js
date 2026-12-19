// Run in a fresh Chrome profile. This writes test saves.
// node tools/capture.mjs 'http://127.0.0.1:5248/?seed=7' "import('/tools/check-shadow-ranks.js').then(m => m.default())"
import * as c from '../src/companions';
import * as p from '../src/progression';
import { toggleInventory } from '../src/inventory';
import { toggleLevelMenu } from '../src/level-menu';
import { closeMenu } from '../src/menu';

export default async function checkShadowRanks() {
  const {cap, state, player, progress} = __ronin;
  await cap.scene({view:'game', settle:3, hud:true});
  const check = (ok, what) => { if (!ok) throw Error(what+' '+JSON.stringify({rank:p.rank(id),free:p.freePoints(),menu:state.menu,held:c.ownedShadows()})); };
  const id = 'sombra:jefe', other = 'sombra:iron';
  progress.setLevel(50);
  const key = 'ronin-ascii.items.'+state.cls;
  localStorage.setItem(key, JSON.stringify({companions:[id], defeatedBosses:['jefe','iron']}));
  c.resetCompanions();
  const free = p.freePoints(), mon = state.mon, jade = state.jade;
  check(p.upgradeShadow(other)==='missing' && p.freePoints()===free,'unowned');
  function strike(mode) {
    cap.clearEnemies();
    state.viewMode = mode;
    c.resetCompanions();
    c.trySummonShadow();
    const tick = () => { state.time += 1/60; c.updateCompanions(1/60); };
    for(let i=0;i<100;i++) tick();
    const ally = c.getActiveCompanionTargets()[0];
    ally.pos.set(-3,player.pos.y,1.5);
    const e=cap.placeOni('oni',2);
    e.g.position.set(-1,player.pos.y,1.5);
    for(let i=0;i<120 && e.hp===e.maxHp;i++) tick();
    const dealt = e.maxHp-e.hp;
    check(dealt>0,'no contact');
    return dealt;
  }
  const base = strike('3d');
  toggleInventory();
  const tab = [...document.querySelectorAll('.inv-tab')].find(t => t.textContent.includes('Sombras de jefes'));
  check(tab,'inventory');
  tab.click();
  check(document.querySelector('.inv-cta-alt')?.textContent.includes('2 pts'),'cost');
  document.querySelector('.inv-cta-alt').click();
  check(p.rank(id)===2 && p.freePoints()===free-2,'inventory upgrade');
  closeMenu();
  toggleLevelMenu();
  const row = () => [...document.querySelectorAll('.lv-tech')].find(el => el.textContent.includes(c.COMPANIONS[id].name));
  check(row(),'level menu');
  for (const cost of [3,4,5]) {
    const before = p.freePoints();
    row().querySelector('button').click();
    check(p.freePoints()===before-cost,'rank cost '+cost);
  }
  row().querySelector('button').click();
  closeMenu();
  check(p.rank(id)===5 && p.freePoints()===free-14 && state.mon===mon && state.jade===jade,'cap');
  p.loadProgress();
  check(p.rank(id)===5 && p.rank(other)===1 && p.freePoints()===free-14,'reload');
  const upgraded = strike('hybrid');
  check(Math.abs(upgraded/base-1.6)<.0001,'rank multiplier '+base+' -> '+upgraded);
  check(p.respec()==='ok' && p.freePoints()===free && p.rank(id)===1,'respec');
  const refunded = p.freePoints();
  c.clearCompanion();
  state.cls = 'jinwoo';
  const profileKey = 'ronin-ascii.progress.'+state.cls;
  localStorage.setItem(profileKey,JSON.stringify({level:30, ranks:{iai:2},stats:{vigor:5}}));
  p.loadProgress();
  localStorage.setItem('ronin-ascii.items.'+state.cls,JSON.stringify({companions:['soldado','batallon','lobo'],soldiers:3}));
  c.resetCompanions();
  check(p.freePoints()===p.pointsAt(30)-7 && p.rank('iai')===2,'legacy profile');
  check(c.trainableShadows().length===2 && p.upgradeShadow('lobo')==='missing','regular companion');
  for (const guard of ['soldado','batallon']) check(p.upgradeShadow(guard)==='ok','Jin '+guard);
  p.loadProgress();
  check(p.rank('soldado')===2 && p.rank('batallon')===2 && p.freePoints()===p.pointsAt(30)-11,'Jin ranks');
  for (let i=p.freePoints(); i>0; i--) check(p.spendPoint(p.stat('vigor')<50?'vigor':'agilidad')==='ok','spending');
  check(p.upgradeShadow('soldado')==='none' && p.rank('soldado')===2,'overspending');
  return {free,spent:14,base,upgraded,refunded,shadow:c.COMPANIONS[id].name,guards:c.trainableShadows()};
}
