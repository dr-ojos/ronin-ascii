import { resetWeapons } from './weapons';
import { resetArmor } from './armor';
import { dressUp } from './outfit';
import { resetSpecial } from './special';
import { resetCompanions } from './companions';
import { player, state } from './state';
import { baseHp, ensureMinMaxHp } from './progression';
import { saveVault } from './vault';

const RONIN_RESTORE_KEY = 'ronin-ascii.restore.ronin-420-jade17';
/** one-time restore of the ronin's 420 max HP and 17 jade seals lost before jade was persisted in the vault */
function restoreRoninOnce() {
  if (state.cls !== 'ronin') return;
  try {
    if (localStorage.getItem(RONIN_RESTORE_KEY) === '1') return;
    ensureMinMaxHp(420);
    if (state.jade < 17) { state.jade = 17; saveVault(); }
    localStorage.setItem(RONIN_RESTORE_KEY, '1');
  } catch { /* no storage */ }
}

/** arm and dress the avatar as the stored class (on load, and after a pick) */
export function outfitClass() {
  resetWeapons();
  resetSpecial();
  resetCompanions();
  player.maxHp = player.hp = baseHp();
  resetArmor();
  restoreRoninOnce();
  dressUp();
}
