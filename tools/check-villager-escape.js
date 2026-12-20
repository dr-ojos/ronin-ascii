// Run with tools/capture.mjs on a fresh profile. Advance the civilian clock
// independently to hold the gap between two waves open for the entire test.
(async () => {
  const { scene, cap, state, player } = window.__ronin;
  const live = name => import(performance.getEntriesByType('resource')
    .find(e => new URL(e.name).pathname === '/src/'+name+'.ts')?.name ?? '/src/'+name+'.ts');
  const { updateVillagers } = await live('villagers');
  const { villageRaidStatus, updateEncounters } = await live('encounters');
  const { enemies } = await live('enemies');
  const { updateEnemies } = await live('enemy-ai');
  const { place, PLACES, roadVillages = [], northernVillages } = await live('map');
  const { marketStalls } = await live('settlements');
  const { MARKETS } = await live('market-villages');
  const { townCampsOf } = await live('liberation');
  const check = (ok, msg) => { if (!ok) throw Error(msg); };
  const residents = p => scene.getObjectsByProperty('name','villager')
    .filter(v => Math.hypot(v.position.x-p.x,v.position.z-p.z) < p.r);
  const advance = seconds => {
    for (let i=0; i<seconds*20; i++) updateVillagers(.05);
  };
  const checkRun = (locals, label, singleHit = false) => {
    const ran = new Set();
    for (let j=0; j<40; j++) {
      if (singleHit) player.attackT = j === 0 ? .1 : -1;
      const before = locals.map(v=>v.position.clone());
      updateVillagers(.025);
      locals.forEach(({position:p},i) => {
        if (Math.hypot(p.x-before[i].x,p.z-before[i].z) > 3 * .025) ran.add(i);
      });
    }
    check(ran.size === locals.length, label+' fled: '+ran.size+'/'+locals.length);
  };
  document.querySelector('#go').click();
  await cap.step(8);
  cap.freeze(true);
  const tick = elapsed => updateEncounters(.01,elapsed);
  tick(101);
  // The raid planner can retry if it failed to find enough spawn points.
  for (let i=0; i<5 && !villageRaidStatus(); i++) tick(5);
  const raid = villageRaidStatus();
  check(raid?.warning === 30, 'Missing warning');
  await cap.scene({settle:6, at:[raid.x,raid.z]});
  const local = residents(PLACES.find(t=>t.name===raid.name));
  check(local.length > 0, 'Missing residents');
  const vendors = local.filter(v => marketStalls.some(({x,z,yaw}) =>
    Math.hypot(v.position.x-x+1.24*Math.sin(yaw),v.position.z-z+1.24*Math.cos(yaw)) < .05));
  // In a village without stalls watch the neighbours beside the well.
  if (!vendors.length) vendors.push(...local.slice(0,2));
  const stalls = vendors.map(v=>v.position.clone());
  const atStall = (v,i) => v.visible && v.position.distanceTo(stalls[i]) < .1;
  tick(29);
  advance(3);
  check(vendors.every(atStall), 'Vendors fled during the warning');
  tick(1);
  check(villageRaidStatus()?.fighting, 'Raid did not start');
  checkRun(local,'raid');
  for (const e of enemies) if (e.camp.villageRaid) e.hp=0;
  updateEnemies(.01);
  check(villageRaidStatus()?.remaining && !enemies.some(e=>e.camp.villageRaid), 'Expected gap between waves');
  advance(90);
  check(!vendors.some(atStall), 'Vendors returned between waves');
  player.pos.x += 85;
  tick(.1);
  check(!villageRaidStatus(), 'Raid still active after retreat');
  player.pos.x = raid.x;
  advance(90);
  check(vendors.every(atStall), 'Vendors did not return');
  const totals = {};
  state.eclipseOpen = true;
  for (const id of ['alba','claro','refugio-eclipse','pueblo','aldea',...[...roadVillages,...northernVillages].map(t=>t.id)]) {
    const town = place(id), m = MARKETS.find(m=>m.id===id);
    // Remove occupation patrols so that only the single strike triggers flight.
    for (const c of townCampsOf(id)) { c.roster = []; c.clearedAt = state.time; }
    const at = m ? [m.x,m.z+4] : [town.x+2,town.z+6];
    await cap.scene({at,settle:6,mode:id==='pueblo'?'hybrid':'3d'});
    advance(3.5);
    const people = residents(town);
    check(people.length > 0, 'Population '+id);
    checkRun(people,id,true);
    totals[id] = people.length;
    advance(90);
  }
  return {raid:raid.name, stayedAwayBetweenWaves:true, returned:true, fled:totals};
})()
