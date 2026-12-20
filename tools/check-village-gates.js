// node tools/capture.mjs 'http://127.0.0.1:5358/?seed=7' "$(cat tools/check-village-gates.js)"
(async () => {
  const { state, player, cap, scene } = window.__ronin;
  const live = name => import(performance.getEntriesByType('resource')
    .find(e => new URL(e.name).pathname === '/src/'+name+'.ts')?.name ?? '/src/'+name+'.ts');
  const { destinations, villageGates, gateOpen } = await live('village-gates');
  const { updateMinimap, resetMinimap } = await live('minimap');
  const { syncVillageGates } = await live('waysides');
  const { nearTravelGate, tryMapTravel, updateTeleport } = await live('teleport');
  const { obstacleTop, collidersAt } = await live('physics');
  const { surfaceY, toWorld } = await live('structures');
  const { inNorth } = await live('frontier');
  const { discovered, reset } = await live('encounters');
  const { resetWeapons } = await live('weapons');
  const { readVault, mergeVaults, parseVault } = await live('vault');
  const { raidApproaches, raidTargets } = await live('village-raids');
  const check = (ok, why) => { if (!ok) throw Error(why); };
  const pin = d => document.querySelector('[aria-label="Viajar a '+d.name+'"]');
  const arch = d => scene.getObjectByName('torii-'+d.id);
  const posts = (d,clear) => {
    for (const sign of [-1,1]) {
      const p = toWorld(d.x,d.z,d.yaw??0,sign*2.3*1.16,0);
      check(collidersAt(...p).filter(c=>c.x===p[0] && c.z===p[1]).length===(clear?0:1),'Post collision '+d.id);
    }
  };
  document.querySelector('#go').click();
  await cap.step(8);
  cap.freeze(true);
  state.bigMap=true;
  updateMinimap(.1);
  for (const d of villageGates) {
    check(!arch(d) && pin(d).hidden && !tryMapTravel(d),'Locked gate '+d.id);
    posts(d,true);
  }
  state.bigMap=false;
  const visited = [];
  for (const d of villageGates) {
    state.eclipseOpen = inNorth(d.x,d.z);
    player.pos.set(d.x,surfaceY(d.x,d.z),d.z);
    updateMinimap(.1);
    syncVillageGates();
    check(discovered.has(d.id) && gateOpen(d) && arch(d) && nearTravelGate()===d,'Discovery '+d.id);
    posts(d,false);
    const [x,z]=d.landing;
    check(obstacleTop(x,z,.65)===-Infinity && obstacleTop(d.x,d.z,.65)===-Infinity,'Obstructed '+d.id);
    visited.push(d.name);
  }
  for (const target of raidTargets()) check(raidApproaches(target,27).length===27,'Raid blocked '+target.id);
  const saved=readVault();
  check(saved.villageGates.length===villageGates.length-1 && saved.refugeFound, 'Save');
  check(mergeVaults(saved,parseVault('{}')).villageGates.length===saved.villageGates.length,'Cloud union');
  state.villageGates=[]; state.refugeFound=false;
  syncVillageGates();
  for (const d of villageGates) { check(!arch(d),'Leaked arch'); posts(d,true); }
  resetWeapons(); reset(); resetMinimap(); syncVillageGates();
  for (const d of villageGates) check(discovered.has(d.id) && arch(d),'Restoration '+d.id);
  state.eclipseOpen=false;
  state.bigMap=true;
  updateMinimap(.1);
  for (const d of villageGates.filter(d=>inNorth(d.x,d.z))) {
    check(pin(d).hidden && !tryMapTravel(d),'Sealed north '+d.id);
  }
  state.bigMap=false; state.eclipseOpen=true;
  for (const [i,d] of villageGates.entries()) {
    updateTeleport(11);
    await cap.press(i ? 'KeyE' : 'KeyN');
    updateMinimap(.1);
    check(state.bigMap && !pin(d).hidden && !pin(d).disabled,'Unavailable '+d.id);
    if (!i) {
      const boxes = destinations.map(v=>pin(v).getBoundingClientRect());
      const { TOP,DEPTH } = await live('frontier');
      const map = document.querySelector('#bigmap').getBoundingClientRect();
      for (const d of destinations) {
        const x = map.left+map.width*(.5+d.x/DEPTH), y = map.top+map.height*(TOP+d.z)/DEPTH;
        check(!boxes.some(b=>x>=b.left && x<=b.right && y>=b.top && y<=b.bottom),'Covered marker '+d.id);
      }
      for (const [j,a] of boxes.entries()) {
        check(a.width && a.left>=0 && a.top>=35 && a.right<=innerWidth && a.bottom<=innerHeight,'Clipped '+destinations[j].id);
        for (const b of boxes.slice(j+1)) check(a.right<=b.left || a.left>=b.right || a.top>=b.bottom || a.bottom<=b.top, 'Overlapping '+destinations[j].id);
      }
    }
    pin(d).click();
    check(!state.bigMap && nearTravelGate()===d && player.pos.x===d.landing[0] && player.pos.z===d.landing[1],'Landing '+d.id);
    updateMinimap(.1);
  }
  return {visited, active:destinations.length, saved:true, roundTrip:true};
})()
