import { state } from './state';
import { techMult } from './progression';
import { addStagger, damageTaken } from './boss-mechanics';
import { techniqueDamage } from './technique-damage';
import { weapon } from './weapons';
import { weaponDmg } from './weapon-upgrades';
import type { TechniqueId } from './techniques';
import type { Enemy } from './types';

export function specialDamage(e: Enemy, amount: number, id: TechniqueId) {
  // Apply the equipped weapon once, including burns and delayed strikes. The
  // clones already land many independent cuts, so retain their partial scaling.
  const blade = weaponDmg(weapon());
  const power = id === 'espectros' ? .7 + .3 * blade : Math.max(1, blade);
  const dmg = techniqueDamage(e, id, amount * power * techMult(id) * damageTaken(e), state.time);
  if (dmg > 0) {
    e.hp -= dmg;
    addStagger(e, dmg * 1.5);
  }
  return dmg;
}
