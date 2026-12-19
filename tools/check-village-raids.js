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
  const { place } = await live('map');
  const { POINTS } = await live('score');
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
  check(raidTargets().map(t=>t.id).sort().join() === 'alba,claro', 'Locked or occupied village');
  state.eclipseOpen = state.refugeFound = true;
  const sites = [...raidTargets(), ...['aldea','pueblo'].map(id=>({...place(id),z:place(id).z+4}))];
  check(sites.length === 5, 'Northern refuge');
  for (const site of sites) for (let i=0;i<5;i++) {
    check(raidApproaches(site,21).length === 21, 'Blocked approaches at '+site.id);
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
  check(document.querySelector('.travel-pin.threatened')?.textContent.includes(target.name),'Occluded raid marker');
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
  for (let i=0;i<2;i++) {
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
  const before = state.score;
  clear(actors());
  tick(.1);
  check(!status() && !camp() && !actors().length && msg.textContent.includes('A SALVO'), 'Victory');
  check(state.score-before >= POINTS.camp*c.size+2*POINTS.bossCamp, 'Reward');
  reset();
  tick(101); tick(30);
  check(camp() && !camp().active && status()?.response===90, 'Remote attack');
  tick(89);
  check(status().response===1, 'Should still allow late arrivals');
  tick(1);
  check(!camp() && !status() && state.score===0, 'Unanswered attack');
  tick(301); tick(30);
  await open();
  aid.click(); tick(.1);
  check(actors().length && status()?.fighting,'Late arrival');
  player.pos.x+=85;
  tick(.1);
  check(!status() && !actors().length && !camp(),'Retreat');
  reset(); tick(101); reset();
  check(!status() && !camp(),'Reset');
  return {target:target.name,sites:sites.length,sizes,bosses:bosses.map(b=>b.kind),victory:true,expiry:true,retreat:true};
})()
