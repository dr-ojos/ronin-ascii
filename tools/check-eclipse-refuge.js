// Run via tools/capture.mjs on a new local profile.
(async () => {
  const { cap, player, state, scene } = window.__ronin;
  const live = name => import(performance.getEntriesByType('resource')
    .find(e => new URL(e.name).pathname === '/src/'+name+'.ts')?.name ?? '/src/'+name+'.ts');
  const { REFUGE: m, MARKETS } = await live('market-villages');
  const { lostVillages, marketRings, northTrails, ALL_ROADS } = await live('map');
  const { updateTeleport, canReturnFromShop } = await live('teleport');
  const { discovered } = await live('encounters');
  const { collide } = await live('physics');
  const { surfaceY } = await live('structures');
  const { readVault, parseVault, mergeVaults } = await live('vault');
  const { updateMinimap } = await live('minimap');
  const check = (ok,msg) => { if (!ok) throw Error(msg); };
  document.querySelector('#go').click();
  await cap.step(10);
  cap.freeze(true);
  const at = async (x,z) => {
    player.pos.set(x,surfaceY(x,z),z);
    await cap.step(10);
  };
  const free = (x,z) => {
    const p={x,z}; collide(p,.45);
    check(Math.hypot(p.x-x,p.z-z)<.001,'Blocked at '+[x,z]);
  };
  function labels() {
    const names = [], ctx = CanvasRenderingContext2D.prototype, draw = ctx.fillText;
    ctx.fillText = function (text,...args) {
      if (/Sama|⚒/.test(text)) names.push(text);
      return draw.call(this,text,...args);
    };
    try {
      state.bigMap = true; updateMinimap(.1);
      state.bigMap = false; updateMinimap(.1);
    } finally { ctx.fillText = draw; }
    return names;
  }
  state.eclipseOpen = true;
  await at(m.x,m.z+42);
  check(!state.refugeFound && !labels().length,'Fog revealed refuge before entry');
  await cap.press('KeyB');
  check(player.pos.z===-15.5 && canReturnFromShop(),'Undiscovered teleport');
  await cap.press('KeyB');
  await at(m.x,m.z+4);
  check(discovered.has(m.id) && state.refugeFound,'Missing discovery');
  const known = labels();
  check(known.includes('Sama · Forja') && known.filter(n=>n==='⚒').length>=2,'Map labels '+known);
  const saved = readVault(), old = parseVault('{"eclipseOpen":true}');
  check(!old.refugeFound && saved.refugeFound && mergeVaults(saved,old).refugeFound,'Saved discovery');
  for (const [x,z] of marketRings[MARKETS.indexOf(m)].pts) free(x,z);
  for (const road of ALL_ROADS) if (road.pts.at(-1)[1]===m.z+4) for (const [x,z] of road.pts) free(x,z);
  for (let z=4;z>=-24;z-=.25) free(m.x,m.z+z);
  for (let x=0;x<=21;x+=.25) free(m.x+x,m.z-17.5);
  for (let z=-17.5;z>=-24;z-=.25) free(m.x+11.5,m.z+z);
  const shops = [];
  for (const [x,name,title] of [[0,'Sama','Tienda de Sama'],[11.5,'Eira','Fragua del Alba']]) {
    await at(m.x+x,m.z-24);
    check(state.indoors && scene.getObjectByName(name).position.distanceTo(player.pos)<2.2,'NPC '+name);
    await cap.press('KeyE');
    const text = document.querySelector('#shop-title').textContent;
    check(state.menu==='shop' && text.includes(title),'Menu '+text);
    shops.push(text);
    await cap.press('Escape');
  }
  for (const p of lostVillages) {
    await at(p.x,p.z);
    check(discovered.has(p.id) && scene.getObjectByName(p.id).visible,'Missing ruins '+p.id);
    for (const road of northTrails) for (const [x,z] of road.pts) if (Math.hypot(x-p.x,z-p.z)<p.r) free(x,z);
  }
  updateTeleport(11);
  const before=player.pos.clone();
  await cap.press('KeyB');
  check(canReturnFromShop() && player.pos.x===m.x && player.pos.z===m.z-15.5,'Unlocked teleport');
  await cap.press('KeyB');
  check(player.pos.distanceTo(before)<.01,'Return to field');
  // Simulate starting another run with the same class.
  const { resetWeapons } = await live('weapons');
  const { reset } = await live('encounters');
  state.refugeFound = false;
  resetWeapons(); reset();
  check(state.refugeFound && discovered.has(m.id) && labels().includes('Sama · Forja'),'Lost on restart');
  return { known, shops, ruins:lostVillages.map(p=>p.id), roundTrip:true };
})()
