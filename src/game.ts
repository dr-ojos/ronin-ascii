// One simulation step: player, oni, encounters and effects.
import { cellMat } from './ascii';
import { sam } from './avatar';
import { updatePetals } from './world';
import { updatePlayer } from './player';
import { updateKi } from './ki';
import { updatePotion } from './potion';
import { updateCompanions } from './companions';
import { updateEnemies } from './enemy-ai';
import { updateBattle, updateMusic } from './battle';
import { updateEncounters } from './encounters';
import { updateDungeon } from './dungeon';
import { updateWorldEvents } from './world-events';
import { updateLiberation } from './liberation';
import { updateFx } from './fx';
import { updateSpecial } from './special';
import { updateMsg } from './hud';
import { updateShop } from './shop';
import { updateTemples } from './temples';
import { shopStageActive } from './shop-stage';
import { updateArmor } from './armor';
import { updateMenu } from './menu';
import { updateProgression } from './progression';
import { updateLevelFx } from './level-fx';
import { applyWeapon, weapon } from './weapons';
import { updateWeaponMastery } from './weapon-upgrades';
import { state } from './state';

export function update(dt: number, elapsed = dt) {
  state.time += dt;
  cellMat.uniforms.uTime.value = state.time;
  cellMat.uniforms.uHit.value = Math.max(0, cellMat.uniforms.uHit.value - dt * 3);
  updateMsg(dt);
  updateMusic(dt);
  updatePetals(dt);
  updateMenu(dt);
  // a menu (the smith's shop, your look) pauses everything; the look menu circles the camera round you
  if (state.menu) {
    sam.root.visible = true;   // a menu can open mid-blink (invulnerable): never leave the ronin hidden
    if (shopStageActive()) updateShop(dt);
    else if (state.menu === 'custom') state.yaw += dt * 0.5;
    return;
  }

  if (!state.playing) { state.yaw += dt * 0.15; return; }
  if (state.dead) { sam.root.rotation.z = Math.min(sam.root.rotation.z + dt * 2, Math.PI / 2); return; }
  sam.root.rotation.z = 0;

  updatePlayer(dt);
  updateKi(dt);
  updatePotion(dt);
  updateCompanions(dt);
  updateEnemies(dt);
  updateBattle(dt);
  updateEncounters(dt);
  // Portal deadlines use active play time even during hit stop or slow frames.
  updateDungeon(dt, elapsed);
  if (!state.inDungeon) {
    updateWorldEvents(dt);
    updateLiberation(dt);
    updateShop(dt);
    updateTemples(dt);
  }
  updateArmor(dt);
  updateSpecial(dt);
  updateFx(dt);
  updateProgression(dt);
  updateLevelFx(dt);
  updateWeaponMastery(dt, weapon(), () => applyWeapon());
}
