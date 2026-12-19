// One simulation step: player, oni, encounters and effects.
import { cellMat } from './ascii';
import { sam } from './avatar';
import { updatePetals } from './world';
import { repelPlayer, updatePlayer } from './player';
import { resetKi, updateKi } from './ki';
import { updatePotion } from './potion';
import { updateCompanions, repelCompanions } from './companions';
import { solidWard } from './calamity-ward';
import { enemies } from './enemies';
import { clearEnemyAttack } from './enemy-moves';
import { challenge } from './errant-duel';
import { updateErrantMist } from './errant-mist';
import { clearEnemyHazards, updateEnemies } from './enemy-ai';
import { updateBattle, updateMusic } from './battle';
import { nearEclipseAltar, updateEncounters } from './encounters';
import { updateDungeon } from './dungeon';
import { updateWorldEvents } from './world-events';
import { updateLiberation } from './liberation';
import { updateFx } from './fx';
import { clearSpecialEffects, updateSpecial } from './special';
import { updateMsg } from './hud';
import { updateTravelers } from './travelers';
import { nearTravelGate } from './teleport';
import { updateShop } from './shop';
import { updateTemples } from './temples';
import { shopStageActive } from './shop-stage';
import { updateArmor } from './armor';
import { updateMenu } from './menu';
import { saveProgress, updateProgression } from './progression';
import { updateLevelFx } from './level-fx';
import { applyWeapon, weapon } from './weapons';
import { updateWeaponMastery } from './weapon-upgrades';
import { DEFEAT_MENU_DELAY, player, state } from './state';
import { saveVault } from './vault';

function updateDeath(dt: number) {
  // Clear the last attack only after its simulation step has finished.
  if (dt <= 0) return;
  if (state.deathTime === 0) {
    saveProgress(); saveVault();
    clearEnemyHazards();
    for (const en of enemies) {
      clearEnemyAttack(en);
      en.ring.visible = false;
      en.model?.setFlash(0);
    }
    clearSpecialEffects();
    resetKi();
    player.attackT = -1;
    player.orbCast = null;
    player.dashT = player.moving = 0;
    player.rushing = false;
    player.pos.y -= player.jumpY;
  }
  // Let the killing blow and its trail settle without running combat AI.
  if (state.deathTime < DEFEAT_MENU_DELAY) {
    for (const en of enemies) en.model?.update(dt, { moving: 0, speed: 0, state: 'idle', phase: en.phase });
  }
  state.deathTime += dt;
  updateErrantMist(dt);
  updateLevelFx(dt);
  updateFx(dt);
}

export function update(dt: number, elapsed = dt) {
  state.time += dt;
  cellMat.uniforms.uHit.value = Math.max(0, cellMat.uniforms.uHit.value - dt * 3);
  updateMsg(elapsed);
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
  if (state.dead) return updateDeath(dt);

  sam.root.rotation.z = 0;
  updatePlayer(dt);
  updateKi(dt);
  updatePotion(dt);
  updateCompanions(dt);
  updateEnemies(dt);
  if (challenge) return;
  if (state.dead) return updateDeath(dt);
  updateBattle(dt);
  updateEncounters(dt, elapsed);
  if (challenge) return;
  // Portal deadlines use active play time even during hit stop or slow frames.
  updateDungeon(dt, elapsed);
  if (!state.inDungeon) {
    updateWorldEvents(dt);
    updateLiberation(dt);
    updateShop(dt);
    updateTemples(dt);
    if (!state.bigMap && !state.prompt && nearEclipseAltar()) state.prompt = '[ E ] Altar del Eclipse · Revancha';
    if (!state.bigMap && !state.prompt && nearTravelGate()) state.prompt = '[ E ] Torii · elegir destino';
  }
  updateTravelers(dt);
  updateArmor(dt);
  updateSpecial(dt);
  if (state.dead) return updateDeath(dt);
  // Resolve last: the titan, its pulls and player techniques can all move this frame.
  const ward = solidWard();
  if (ward && !state.dead && !state.inDungeon) {
    repelPlayer(ward.center, ward.radius);
    repelCompanions(ward.center, ward.radius);
  }
  updateFx(dt);
  updateProgression(dt);
  updateLevelFx(dt);
  updateWeaponMastery(dt, weapon(), () => applyWeapon());
}
