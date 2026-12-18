import { state } from './state';
import { techMult } from './progression';
import { addStagger, damageTaken } from './boss-mechanics';
import { techniqueDamage } from './technique-damage';
import type { TechniqueId } from './techniques';
import type { Enemy } from './types';

export function specialDamage(e: Enemy, amount: number, id: TechniqueId) {
  const dmg = techniqueDamage(e, id, amount * techMult(id) * damageTaken(e), state.time);
  if (dmg > 0) {
    e.hp -= dmg;
    addStagger(e, dmg * 1.5);
  }
  return dmg;
}
