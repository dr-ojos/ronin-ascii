// node tools/capture.mjs 'http://127.0.0.1:5248/?seed=7' "import('/tools/check-errant-wards.js').then(m => m.default())"
import { guardWard, wardInfo, updateCalamityWards, shieldRadius } from '../src/calamity-ward';
import { spawnEnemy } from '../src/enemies';
import { updateEnemies, staggerEnemy } from '../src/enemy-ai';
import { addStagger } from '../src/boss-mechanics';
import { updateHud } from '../src/hud';
import { clearEnemyAttack } from '../src/enemy-moves';

// Cross each threshold mid-swing, then try to interrupt the protected strike.
export default async function checkErrantWards(pictures = false) {
  const { cap, player, state, enemies } = window.__ronin;
  const result = [];
  cap.VIEWS.game = { dist: 9, pitch: .55, yaw: 0, face: Math.PI };
  for (const mode of ['3d','hybrid']) {
    await cap.scene({ mode, hud:true, settle:3 });
    const kind = 'xiakeMaldito', x = player.pos.x, z = player.pos.z - 2.6;
    spawnEnemy({ x,z,r:8,leash:40,size:1,kinds:[kind],roster:[kind],tier:0,active:true,clearedAt:-1,temp:true,hunter:true },kind,x,z);
    const foe = enemies.at(-1);
    const check = (ok,msg) => {
      if (!ok) throw Error(JSON.stringify({mode,msg,phase:foe.errantWards,state:foe.state,hp:foe.hp,ward:wardInfo(foe),player:player.hp}));
    };
    const tick = () => {
      state.time += 1/60;
      updateEnemies(1/60);
      updateCalamityWards(1/60);
    };
    foe.errant = 'duel';
    for (const [index,threshold] of [.75,.5,.25].entries()) {
      clearEnemyAttack(foe);
      Object.assign(foe,{state:'chase',swings:1,t:0,cd:0});
      foe.g.position.set(x,player.pos.y,z);
      player.hp = player.maxHp = 500;
      player.invuln = 0;
      tick();
      const attack = foe.attack;
      check(attack && foe.state === 'windup','no opening attack');
      foe.hp = 0;
      foe.killedByCompanion = true;
      tick();
      const lock = threshold * foe.maxHp;
      check(foe.hp === lock && !foe.killedByCompanion && wardInfo(foe)?.frac === 1,'threshold');
      check(foe.attack === attack && shieldRadius(foe) > 0,'lost attack');
      foe.hp -= Math.round(foe.maxHp * [.12,.16,.20][index])/2;
      tick();
      check(Math.abs(wardInfo(foe).frac - .5)<.0001 && foe.hp === lock,'shield damage');
      for(let i=0;i<100 && player.hp===500;i++) {
        staggerEnemy(foe,2);
        addStagger(foe,foe.maxHp);
        tick();
      }
      check(player.hp === 400 && foe.hp === lock,'protected strike');
      updateHud(0,true);
      const label = document.querySelector('[data-r="bossWardName"]').textContent;
      check(label.includes(wardInfo(foe).name.toUpperCase()),'ward HUD');
      if (pictures) await cap.shot('errante-velos/'+mode+'-'+(index+1));
      result.push({ mode,label, damage:500-player.hp, hp:foe.hp/foe.maxHp });
      foe.hp = 0;
      tick();
      check(!wardInfo(foe) && foe.hp === lock && !shieldRadius(foe),'break');
      foe.hp -= 1;
      tick();
      check(!wardInfo(foe) && foe.hp === lock-1,'repeated veil');
    }
    foe.hp = 0;
    guardWard(foe);
    check(foe.hp===0 && !wardInfo(foe),'fourth veil');
    foe.state='return';
    guardWard(foe);
    check(foe.errantWards===0,'return');
    cap.clearEnemies();
    updateCalamityWards(1/60);
  }
  return result;
}
