// node tools/capture.mjs 'http://127.0.0.1:5248/?seed=7' "import('/tools/check-special-hits.js').then(m => m.default())"
import { TECHNIQUES } from '../src/techniques';
import { templeBases } from '../src/fusion-techniques';
import { trySpecial, updateSpecial, clearSpecialEffects } from '../src/special';
import { absorbHit } from '../src/sutra-shield';
import { spawnEnemy } from '../src/enemies';
import { weaponDmg } from '../src/weapon-upgrades';
import { weapon } from '../src/weapons';

// A stationary boss isolates damage from dodges, knockback and allies. Tick the
// real spells, including delayed hits, without advancing the enemy AI.
export default async function checkSpecialHits() {
  const {cap, state, player, enemies, progress} = __ronin;
  await cap.scene({view:'game', settle:3});
  progress.setLevel(100);
  state.weapon = 'masamune';
  state.weaponLevels.masamune = 15;
  const start = player.pos.clone(), face = player.face;
  const result = {weapon: weaponDmg(weapon()), damage: {}};
  for (const [i,id] of Object.keys(TECHNIQUES).entries()) {
    clearSpecialEffects();
    cap.clearEnemies();
    player.pos.copy(start);
    player.face = face;
    player.dancing = false;
    const x = start.x + 2.5*Math.sin(face), z = start.z + 2.5*Math.cos(face);
    spawnEnemy({x,z,r:8,leash:40,size:1,kinds:['jefe'],roster:['jefe'],tier:0,active:true,clearedAt:-1,temp:true},'jefe',x,z);
    const e = enemies.at(-1);
    e.affixes = [];
    e.staggerNeed = 1e9;
    result.hp = e.maxHp;
    state[i%2 ? 'technique2' : 'technique'] = id;
    state.special = state.special2 = 1;
    trySpecial(i%2 + 1);
    for (let frame=0; frame<300; frame++) {
      state.time += 1/30;
      updateSpecial(1/30);
      if (id === 'sutras' && frame === 20 && !absorbHit()) throw Error('Sutra did not block');
    }
    result.damage[id] = +(e.maxHp-e.hp).toFixed(2);
    if (!(result.damage[id] > 0)) throw Error(JSON.stringify(result));
  }
  if (result.damage.agua < 5 * result.weapon - .01) throw Error('Lunar wave lost weapon scaling');
  for (const [id,base] of Object.entries(templeBases)) {
    if (result.damage[id]<2*result.damage[base]) throw Error(id+' lost its damage advantage over '+base);
  }
  return result;
}
