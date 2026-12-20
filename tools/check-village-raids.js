// Run via tools/capture.mjs with a fresh profile. Fast-forward only the
// encounter clock; use the actual map, enemy deaths and victory handling.
(async () => {
  const { state, player, cap } = window.__ronin;
  const live = name => import(performance.getEntriesByType('resource')
    .find(e => new URL(e.name).pathname === '/src/'+name+'.ts')?.name ?? '/src/'+name+'.ts');
  const { updateEncounters, villageRaidStatus: status, reset, camps } = await live('encounters');
  const { enemies, isBoss } = await live('enemies');
  const { update } = await live('game');
  const { updateEnemies } = await live('enemy-ai');
  const { updateHud } = await live('hud');
  const { updateMinimap } = await live('minimap');
  const { updateTeleport } = await live('teleport');
  const { triggerWorldEvent } = await live('world-events');
  const { raidTargets, raidApproaches } = await live('village-raids');
  const { place, roadVillages, northernVillages, TRAILS, inLake, RIVER, lineDist } = await live('map');
  const { villageDoors } = await live('structures');
  const { marketStalls } = await live('settlements');
  const { updateVillagers } = await live('villagers');
  const { POINTS, monOf } = await live('score');
  const { chests, dropVillageChest, removeChest, hitChests, updateLoot, tryOpen } = await live('loot');
  const { readVault } = await live('vault');
  const { RARE_IDS } = await live('rare-elements');
  const { partCount } = await live('forge-parts');
  const { obstacleTop, collidersAt } = await live('physics');
  const { surfaceY } = await live('structures');
  const prizes = () => chests.filter(c => c.kind === 'legendario');
  const rareCount = () => RARE_IDS.reduce((n,id) => n + partCount(id),0);
  const check = (ok, message) => { if (!ok) throw Error(message); };
  const actors = () => enemies.filter(e => e.camp.villageRaid);
  const camp = () => camps.find(c => c.villageRaid);
  const tick = elapsed => updateEncounters(.01, elapsed);
  const aid = document.querySelector('.travel-aid');
  const msg = document.querySelector('#msg');
  const open = async () => {
    await cap.press('KeyN');
    updateTeleport(11);
    updateMinimap(.1);
    check(state.bigMap && !aid.hidden && !aid.disabled && aid.textContent.includes(status().name), 'Missing aid button');
  };
  document.querySelector('#go').click();
  await cap.step(8);
  cap.freeze(true);
  const initial = ['alba','claro',...roadVillages.map(t=>t.id)];
  check(raidTargets().map(t=>t.id).sort().join() === initial.sort().join(), 'Locked or occupied village');
  const origin = player.pos.clone();
  const villages = [];
  state.eclipseOpen = true;
  for (const site of [...roadVillages,...northernVillages]) {
    const {id,x,z,roads} = site;
    const near = (u,v) => Math.hypot(x-u,z-v)<site.r;
    const houses = villageDoors.filter(([u,v])=>near(u,v)).length;
    const stalls = marketStalls.filter(s=>near(s.x,s.z)).length;
    check(houses>=(site.road ? 9 : 10) && stalls>=4, 'Empty village '+id+' '+houses+'/'+stalls);
    player.pos.set(x,surfaceY(x,z+4),z+4);
    updateVillagers(.016);
    const locals = window.__ronin.scene.getObjectsByProperty('name','villager').filter(v=>v.visible);
    check(locals.length>=10 && obstacleTop(x,z+4,1)===-Infinity,'Missing locals or blocked landing '+id);
    if (site.road) {
      check(TRAILS.includes(site.road) && lineDist(x,z,site.road)<.01,'Disconnected northern village '+id);
      for (const [u,v] of site.road.pts) if (near(u,v)) {
        check(!inLake(u,v,2) && obstacleTop(u,v,1)===-Infinity, 'Blocked street '+id);
      }
    } else check(roads.length===2,'Missing village fork');
    for (const road of roads ?? []) {
      check(TRAILS.some(t=>lineDist(...road.pts.at(-1),t)<.01) && Math.hypot(road.pts[0][0]-x,road.pts[0][1]-z)<15, 'Disconnected road '+id);
      for (const [u,v] of road.pts) {
        check(!inLake(u,v,2) && lineDist(u,v,RIVER)>10 && obstacleTop(u,v,.55)===-Infinity, 'Blocked road '+id+' '+[u,v]);
      }
    }
    villages.push([id,houses,stalls,locals.length]);
  }
  player.pos.copy(origin);
  updateVillagers(.016);
  state.eclipseOpen = state.refugeFound = true;
  const sites = [...raidTargets(), ...['aldea','pueblo'].map(id=>({...place(id),z:place(id).z+4}))];
  check(sites.length === 5+roadVillages.length+northernVillages.length, 'Northern refuge');
  for (const site of sites) for (let i=0;i<5;i++) {
    check(raidApproaches(site,27).length === 27, 'Blocked approaches at '+site.id);
  }
  for (const site of sites) {
    const chest = dropVillageChest(site.x, site.z);
    const distance = Math.hypot(chest.x-site.x,chest.z-site.z);
    check(distance > 3 && distance < 12, 'Prize blocked the landing at '+site.id);
    removeChest(chest);
    check(obstacleTop(chest.x,chest.z,1.1) === -Infinity, 'Blocked prize site '+site.id);
  }
  state.eclipseOpen = state.refugeFound = false;
  tick(101);
  const target = status();
  check(target?.warning === 30 && msg.textContent.includes(target.name) && msg.textContent.includes('30 segundos'), 'Announcement');
  state.menu = 'shop';
  update(.01,5);
  state.menu = null;
  check(status().warning === 30, 'Menu should pause the countdown');
  check(!triggerWorldEvent(), 'Overlapping calamity');
  updateHud(.1,true);
  check(document.querySelector('.th-event').textContent.includes('30 s'), 'Missing countdown');
  await open();
  if (target.name===place('claro').name) check(document.querySelector('.travel-pin.threatened')?.textContent.includes(target.name),'Occluded raid marker');
  aid.click();
  check(!state.bigMap && player.pos.x===target.x && player.pos.z===target.z,'Wrong landing');
  await cap.step(4);
  tick(29);
  check(status().warning === 1 && !actors().length && !camp(), 'Early spawn');
  tick(1);
  const c = camp();
  check(c?.active && actors().length===c.massAttack.waves[0].length,'First wave');
  const sizes = [];
  const clear = foes => {
    for (const e of foes) e.hp=0;
    updateEnemies(.01);
  };
  check(c.massAttack.waves.length===5 && c.size>=78, 'Small village defense');
  for (let i=0;i<4;i++) {
    check(actors().length===c.massAttack.waves[i].length, 'Missing attackers in wave '+(i+1));
    sizes.push(actors().length);
    check(!actors().some(e=>isBoss(e.kind)), 'Premature boss');
    clear(actors());
    check(c.roster.length && c.clearedAt<0, 'Premature victory');
    updateEncounters(3.6);
  }
  sizes.push(actors().length);
  const bosses = actors().filter(e=>isBoss(e.kind));
  check(bosses.length === 2 && bosses[0].kind!==bosses[1].kind && bosses.every(b=>b.eventPower?.role==='horde'), 'Boss pair');
  await cap.press('KeyT');
  await cap.step(4);
  check(state.viewMode==='hybrid' && status().bossesLeft===2,'Mixto');
  clear([bosses[0]]);
  check(status().bossesLeft===1 && c.clearedAt<0,'One boss remains');
  clear([bosses[1]]);
  check(status().bossesLeft===0 && c.roster.length && c.clearedAt<0, 'Escort still alive');
  check(!prizes().length, 'Chest before all attackers fell');
  const before = state.score;
  clear(actors());
  tick(.1);
  check(!status() && !camp() && !actors().length && msg.textContent.includes('A SALVO'), 'Victory');
  check(state.score-before >= POINTS.camp*c.size+2*POINTS.bossCamp, 'Reward');
  const chest = prizes()[0];
  check(prizes().length===1 && chest.state==='closed' && chest.g?.getObjectByName('luz-legendaria'), 'Legendary chest');
  const collision = () => collidersAt(chest.x,chest.z).some(o => o.x===chest.x && o.z===chest.z);
  check(collision(), 'Missing chest collider');
  player.pos.x+=200;
  updateLoot(.01);
  check(!chest.g && prizes().length===1, 'Unclaimed prize lost');
  const dx=(target.x-chest.x), dz=(target.z-chest.z), k=1.9/Math.hypot(dx,dz);
  player.pos.set(chest.x+k*dx,surfaceY(chest.x,chest.z),chest.z+k*dz);
  updateLoot(.01);
  check(chest.g && state.prompt.includes('cofre legendario'), 'Missing chest prompt');
  const rare = rareCount(), souls = partCount('alma'), jade = state.jade, count = state.chests, money = state.mon;
  player.hp = 1;
  await cap.press('KeyE');
  check(chest.state==='open' && player.hp===player.maxHp && state.chests===count+1,'Opening with E');
  check(rareCount()===rare+1 && partCount('alma')===souls+2 && state.jade===jade+5 && state.mon>=money+monOf(2000,1),'Special loot');
  const saved = readVault();
  check(saved.jade===state.jade && saved.parts.alma===souls+2 && RARE_IDS.reduce((n,id)=>n+(saved.parts[id]||0),0)===rare+1,'Vault');
  tryOpen();
  hitChests(player.pos.x,player.pos.z,0,5,true);
  check(rareCount()===rare+1 && state.chests===count+1, 'Duplicate reward');
  player.pos.x+=20;
  updateLoot(.01);
  check(!collision() && !prizes().length,'Cleared prize');
  const extra = dropVillageChest(target.x,target.z);
  player.pos.set(target.x,surfaceY(target.x,target.z),target.z);
  updateLoot(.01);
  const owned = new Set(state.owned), equipped = state.weapon;
  const random = Math.random;
  try {
    Math.random = () => .01; // Force the bonus on the strike, even if E already won a weapon.
    hitChests(extra.x,extra.z,0,.1,true);
    hitChests(extra.x,extra.z,0,.1,true);
  } finally { Math.random = random; }
  check(extra.state==='open' && rareCount()===rare+2,'Opening with a strike');
  const added = state.owned.filter(id => !owned.has(id));
  check(added.length===1 && ['loto-de-medianoche','mil-grullas'].includes(added[0]),'Missing or duplicate legendary weapon');
  const vault = readVault();
  check(state.weapon===equipped && vault.weapons.includes(added[0]) && vault.newWeapons.includes(added[0]),'Weapon not saved as new or changed equipment');
  check(vault.jade===jade+10 && vault.parts.alma===souls+4,'Weapon replaced guaranteed rewards');
  reset();
  check(!prizes().length, 'Prize after reset');
  tick(101); tick(30);
  check(camp() && !camp().active && status()?.response===90, 'Remote attack');
  tick(89);
  check(status().response===1, 'Should still allow late arrivals');
  tick(1);
  check(!camp() && !status() && !prizes().length && state.score===0, 'Unanswered attack');
  tick(119);
  check(!status(), 'Too early for a repeat raid');
  tick(82); tick(30);
  await open();
  aid.click(); tick(.1);
  check(actors().length && status()?.fighting,'Late arrival');
  player.pos.x+=85;
  tick(.1);
  check(!status() && !actors().length && !camp() && !prizes().length,'Retreat');
  reset(); tick(101); reset();
  check(!status() && !camp(),'Reset');
  return {target:target.name,sites:sites.length,villages,sizes,bosses:bosses.map(b=>b.kind),victory:true,legendaryChest:true,bonus:added[0],expiry:true,retreat:true};
})()
