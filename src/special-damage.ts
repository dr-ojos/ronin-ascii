import { state } from './state';
import { techMult } from './progression';
import { addStagger, damageTaken } from './boss-mechanics';
import { isFusion } from './fusion-techniques';
import { techniqueDamage } from './technique-damage';
import { weapon } from './weapons';
import { weaponDmg } from './weapon-upgrades';
import type { TechniqueId } from './techniques';
import type { Enemy } from './types';

// Scale raw damage once, before the per-target ceiling. Sustained attacks
// also gain extra hits, while the shorter, single-hit arts get more force.
const potency: Record<TechniqueId, number> = {
  siega: 1, gemelos: 1, leviatan: 1, juicio: 1, catedral: 1,
  guadanas: 1, aliento: 1, geiser: 1, cadena: 1, prision: 1,
  fenix: 1, caldera: 1, corona: 1, solNegro: 1,
  tajos: 1.45, iai: 1.28, feijian: 1.2, espectros: 1.15,
  fuego: 1.25, agua: 1.35, viento: 1.3, campana: 1.5, petalos: 1.3,
  rayo: 1.25, cuatroLlamas: 1.2, meteoro: 1.18, hielo: 1.55, tierra: 1.55,
  sutras: 1.6, rueda: 1.25, palma: 1.5, flechas: 1.2, tornado: 1.25
};

export function specialDamage(e: Enemy, amount: number, id: TechniqueId) {
  // Apply the equipped weapon once, including burns and delayed strikes. The
  // clones already land many independent cuts, so retain their partial scaling.
  const blade = weaponDmg(weapon());
  const power = id === 'espectros' ? .7 + .3 * blade : Math.max(1, blade);
  const dmg = techniqueDamage(e, id, amount * potency[id] * power * techMult(id) * damageTaken(e), state.time, isFusion(id));
  if (dmg > 0) {
    e.hp -= dmg;
    addStagger(e, dmg * 1.5);
  }
  return dmg;
}
